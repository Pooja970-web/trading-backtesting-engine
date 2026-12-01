import fs from 'fs';
import path from 'path';

const rows = ['Timestamp,Open,High,Low,Close,Volume'];
let price = 100.0;
let hour = 9;
let minute = 15;

const formatTime = (h, m) =>
  `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

for (let i = 0; i < 300; i++) {
  const ts = formatTime(hour, minute);

  // Create distinct market phases:
  // 0-40: sideways, 40-110: strong uptrend (triggers BUY + TP),
  // 110-180: downtrend (triggers SELL), 180-230: uptrend then sharp crash (triggers SL),
  // 230-300: recovery (leaves an open position for EOD close)
  let drift = 0;
  if (i >= 40 && i < 110) drift = 0.22;
  else if (i >= 110 && i < 180) drift = -0.25;
  else if (i >= 180 && i < 215) drift = 0.30;
  else if (i >= 215 && i < 235) drift = -0.55;
  else if (i >= 235) drift = 0.18;

  const noise = Math.sin(i * 0.7) * 0.35;
  const open = Number(price.toFixed(2));
  const close = Number(Math.max(10, open + drift + noise).toFixed(2));
  const high = Number((Math.max(open, close) + 0.45).toFixed(2));
  const low = Number((Math.min(open, close) - 0.45).toFixed(2));
  const volume = Math.floor(1200 + Math.abs(drift * 4000) + (i % 7) * 150);

  rows.push(`${ts},${open},${high},${low},${close},${volume}`);

  // Inject intentional dirty rows at i === 10 to test sanitization policy
  if (i === 10) {
    rows.push(`${ts},${open},${high},${low},${close},${volume}`); // Duplicate timestamp
    rows.push(`09:26,105,NaN,100,102,1500`); // Missing/NaN value
    rows.push(`09:27,105,101,108,102,1500`); // Invalid High < Low
  }

  price = close;
  minute++;
  if (minute === 60) {
    minute = 0;
    hour++;
  }
}

const outPath = path.resolve('backend/sample_data/market_data.csv');
fs.writeFileSync(outPath, rows.join('\n'), 'utf8');
console.log(`Generated ${rows.length - 1} rows at ${outPath}`);