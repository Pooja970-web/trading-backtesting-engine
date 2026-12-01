import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_CONFIG } from './config/defaults.js';
import { DataProcessor } from './engine/DataProcessor.js';
import { SMACrossoverStrategy } from './engine/Strategy.js';
import { ExecutionEngine } from './engine/ExecutionEngine.js';
import { Reporter } from './engine/Reporter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inputPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(__dirname, '../sample_data/market_data.csv');

const csvContent = fs.readFileSync(inputPath, 'utf8');
const { candles, dataLogs } = DataProcessor.processCSV(
  csvContent,
  DEFAULT_CONFIG.fastPeriod,
  DEFAULT_CONFIG.slowPeriod
);
const strategy = new SMACrossoverStrategy(DEFAULT_CONFIG.fastPeriod, DEFAULT_CONFIG.slowPeriod);
const signals = strategy.generateSignals(candles);
const engine = new ExecutionEngine(DEFAULT_CONFIG);
const { finalCash, trades, equityCurve } = engine.run(candles, signals);
const report = Reporter.generateReport(
  DEFAULT_CONFIG.initialCapital,
  finalCash,
  trades,
  equityCurve,
  dataLogs
);

console.log('\n=== BACKTEST PERFORMANCE SUMMARY ===');
console.table([report.summary]);

console.log('\n=== TRADE HISTORY ===');
console.table(report.trades);

if (report.dataLogs.length > 0) {
  console.log('\n=== DATA CLEANING LOGS ===');
  report.dataLogs.forEach((log) => console.log(`- ${log}`));
}

const outPath = path.resolve(__dirname, '../sample_data/sample_output.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
console.log(`\nFull JSON report exported to: ${outPath}`);