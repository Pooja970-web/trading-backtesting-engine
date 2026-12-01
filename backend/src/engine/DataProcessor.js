export class DataProcessor {
  /**
   * Parses raw CSV text into sanitized, chronologically sorted candles with rolling SMAs.
   */
  static processCSV(csvContent, fastPeriod = 5, slowPeriod = 20) {
    if (!csvContent || typeof csvContent !== 'string') {
      throw new Error('Invalid CSV input: content must be a non-empty string.');
    }

    const lines = csvContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length < 2) {
      throw new Error('CSV must contain a header row and at least one data row.');
    }

    const rawRecords = [];
    const logs = [];

    // Skip header (index 0)
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(',').map((val) => val.trim());
      if (parts.length < 6) {
        logs.push(`Row ${i + 1}: Skipped malformed row (fewer than 6 columns).`);
        continue;
      }

      const [timestamp, openStr, highStr, lowStr, closeStr, volumeStr] = parts;
      const open = Number(openStr);
      const high = Number(highStr);
      const low = Number(lowStr);
      const close = Number(closeStr);
      const volume = Number(volumeStr);

      // Validate numeric fields and logical OHLC bounds
      if (
        !timestamp ||
        [open, high, low, close, volume].some((n) => Number.isNaN(n)) ||
        open <= 0 ||
        high <= 0 ||
        low <= 0 ||
        close <= 0 ||
        volume < 0 ||
        high < low ||
        high < Math.max(open, close) ||
        low > Math.min(open, close)
      ) {
        logs.push(`Row ${i + 1} (${timestamp || 'N/A'}): Dropped invalid/corrupted OHLCV record.`);
        continue;
      }

      rawRecords.push({ timestamp, open, high, low, close, volume });
    }

    // Sort chronologically (supports ISO timestamps or HH:MM strings)
    rawRecords.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    // Deduplicate timestamps (Policy: keep the first valid record for any timestamp)
    const uniqueCandles = [];
    const seenTimestamps = new Set();

    for (const record of rawRecords) {
      if (seenTimestamps.has(record.timestamp)) {
        logs.push(`Timestamp ${record.timestamp}: Duplicate record dropped (kept first).`);
        continue;
      }
      seenTimestamps.add(record.timestamp);
      uniqueCandles.push(record);
    }

    // Compute O(n) rolling Simple Moving Averages using sliding windows
    let fastSum = 0;
    let slowSum = 0;

    const processedCandles = uniqueCandles.map((candle, idx) => {
      fastSum += candle.close;
      if (idx >= fastPeriod) {
        fastSum -= uniqueCandles[idx - fastPeriod].close;
      }

      slowSum += candle.close;
      if (idx >= slowPeriod) {
        slowSum -= uniqueCandles[idx - slowPeriod].close;
      }

      const fastMA = idx >= fastPeriod - 1 ? Number((fastSum / fastPeriod).toFixed(6)) : null;
      const slowMA = idx >= slowPeriod - 1 ? Number((slowSum / slowPeriod).toFixed(6)) : null;

      return {
        ...candle,
        fastMA,
        slowMA,
      };
    });

    return { candles: processedCandles, dataLogs: logs };
  }
}