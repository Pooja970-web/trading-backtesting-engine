export class DataProcessor {
  /**
   * Parses and validates timestamp strings into a numeric sort key (ms or seconds).
   * Supports ISO / "YYYY-MM-DD HH:mm[:ss]" as well as standalone "H:mm" / "HH:mm[:ss]".
   */
  static parseTimestamp(rawTs) {
    if (!rawTs || typeof rawTs !== 'string') return null;
    const ts = rawTs.trim();

    // Case 1: Full date + time (e.g. "2026-01-01 09:59" or "2026-01-01T09:59:00Z")
    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{1,2}:\d{2}(:\d{2})?/.test(ts)) {
      const normalized = ts.includes('T') ? ts : ts.replace(' ', 'T');
      const ms = Date.parse(normalized);
      return Number.isFinite(ms) ? { sortKey: ms, isFullDate: true } : null;
    }

    // Case 2: Time-only (e.g. "9:59", "09:59", "10:00:30")
    const timeMatch = ts.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (timeMatch) {
      const hours = Number(timeMatch[1]);
      const minutes = Number(timeMatch[2]);
      const seconds = Number(timeMatch[3] || 0);
      if (hours > 23 || minutes > 59 || seconds > 59) return null;
      const totalSeconds = hours * 3600 + minutes * 60 + seconds;
      return { sortKey: totalSeconds, isFullDate: false };
    }

    return null;
  }

  static processCSV(csvContent, fastPeriod = 5, slowPeriod = 20) {
    if (!csvContent || typeof csvContent !== 'string') {
      throw new Error('Invalid CSV content provided.');
    }

    const lines = csvContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      throw new Error('CSV must contain a header row and at least one data row.');
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idx = {
      timestamp: headers.indexOf('timestamp'),
      open: headers.indexOf('open'),
      high: headers.indexOf('high'),
      low: headers.indexOf('low'),
      close: headers.indexOf('close'),
      volume: headers.indexOf('volume'),
    };

    if (Object.values(idx).some((i) => i === -1)) {
      throw new Error('Missing required columns: timestamp, open, high, low, close, volume');
    }

    const dataLogs = [];
    const rawRows = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (cols.length < 6) {
        dataLogs.push(`Row ${i + 1}: Malformed row skipped.`);
        continue;
      }

      const timestamp = cols[idx.timestamp];
      const parsedTs = this.parseTimestamp(timestamp);
      if (!parsedTs) {
        dataLogs.push(`Row ${i + 1}: Invalid timestamp "${timestamp}" skipped.`);
        continue;
      }

      const open = Number(cols[idx.open]);
      const high = Number(cols[idx.high]);
      const low = Number(cols[idx.low]);
      const close = Number(cols[idx.close]);
      const volume = Number(cols[idx.volume]);

      const hasInvalidNum = [open, high, low, close, volume].some((v) => !Number.isFinite(v));
      const hasInvalidBounds =
        open <= 0 ||
        high <= 0 ||
        low <= 0 ||
        close <= 0 ||
        volume < 0 ||
        high < low ||
        high < Math.max(open, close) ||
        low > Math.min(open, close);

      if (hasInvalidNum || hasInvalidBounds) {
        dataLogs.push(`Row ${i + 1} (${timestamp}): Invalid OHLCV values skipped.`);
        continue;
      }

      rawRows.push({
        timestamp,
        sortKey: parsedTs.sortKey,
        isFullDate: parsedTs.isFullDate,
        open,
        high,
        low,
        close,
        volume,
      });
    }

    // Handle multi-day time-only datasets if dates weren't embedded:
    // If time resets backward by > 2 hours (e.g., 15:30 -> 09:15), increment day offset
    let dayOffset = 0;
    for (let i = 0; i < rawRows.length; i++) {
      if (!rawRows[i].isFullDate) {
        if (i > 0 && rawRows[i].sortKey < rawRows[i - 1].rawTimeKey - 7200) {
          dayOffset += 86400;
        }
        rawRows[i].rawTimeKey = rawRows[i].sortKey;
        rawRows[i].sortKey += dayOffset;
      }
    }

    // Numeric chronological sort (fixes "9:59" vs "10:00")
    rawRows.sort((a, b) => a.sortKey - b.sortKey);

    // Deduplicate strictly identical timestamps
    const seenKeys = new Set();
    const validCandles = [];
    for (const row of rawRows) {
      if (seenKeys.has(row.sortKey)) {
        dataLogs.push(`Duplicate timestamp (${row.timestamp}) skipped.`);
        continue;
      }
      seenKeys.add(row.sortKey);
      validCandles.push({
        timestamp: row.timestamp,
        open: row.open,
        high: row.high,
        low: row.low,
        close: row.close,
        volume: row.volume,
      });
    }

    if (validCandles.length === 0) {
      throw new Error('No valid OHLCV candles remained after sanitization.');
    }

    // O(n) sliding-window SMAs (uses fastMA / slowMA matching Strategy.js)
    let fastSum = 0;
    let slowSum = 0;

    for (let i = 0; i < validCandles.length; i++) {
      const close = validCandles[i].close;
      fastSum += close;
      slowSum += close;

      if (i >= fastPeriod) fastSum -= validCandles[i - fastPeriod].close;
      if (i >= slowPeriod) slowSum -= validCandles[i - slowPeriod].close;

      validCandles[i].fastMA = i >= fastPeriod - 1 ? fastSum / fastPeriod : null;
      validCandles[i].slowMA = i >= slowPeriod - 1 ? slowSum / slowPeriod : null;
    }

    return { candles: validCandles, dataLogs };
  }
}