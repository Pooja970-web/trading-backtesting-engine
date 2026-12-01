import express from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import { DEFAULT_CONFIG } from '../config/defaults.js';
import { DataProcessor } from '../engine/DataProcessor.js';
import { SMACrossoverStrategy } from '../engine/Strategy.js';
import { ExecutionEngine } from '../engine/ExecutionEngine.js';
import { Reporter } from '../engine/Reporter.js';
import { BacktestRun } from '../models/BacktestRun.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_CSV_PATH = path.resolve(__dirname, '../../sample_data/market_data.csv');

// In-memory fallback store if MongoDB is not configured/running
const inMemoryHistory = [];

function parseConfig(body = {}) {
  return {
    initialCapital: Number(body.initialCapital) || DEFAULT_CONFIG.initialCapital,
    maxAllocationPct:
      body.maxAllocationPct !== undefined
        ? Number(body.maxAllocationPct)
        : DEFAULT_CONFIG.maxAllocationPct,
    transactionFeePct:
      body.transactionFeePct !== undefined
        ? Number(body.transactionFeePct)
        : DEFAULT_CONFIG.transactionFeePct,
    stopLossPct:
      body.stopLossPct !== undefined ? Number(body.stopLossPct) : DEFAULT_CONFIG.stopLossPct,
    takeProfitPct:
      body.takeProfitPct !== undefined ? Number(body.takeProfitPct) : DEFAULT_CONFIG.takeProfitPct,
    fastPeriod: Number(body.fastPeriod) || DEFAULT_CONFIG.fastPeriod,
    slowPeriod: Number(body.slowPeriod) || DEFAULT_CONFIG.slowPeriod,
  };
}

function executePipeline(csvContent, config) {
  const { candles, dataLogs } = DataProcessor.processCSV(
    csvContent,
    config.fastPeriod,
    config.slowPeriod
  );
  const strategy = new SMACrossoverStrategy(config.fastPeriod, config.slowPeriod);
  const signals = strategy.generateSignals(candles);
  const engine = new ExecutionEngine(config);
  const { finalCash, trades, equityCurve } = engine.run(candles, signals);
  return Reporter.generateReport(config.initialCapital, finalCash, trades, equityCurve, dataLogs);
}

async function saveRun(record) {
  if (mongoose.connection.readyState === 1) {
    const doc = await BacktestRun.create(record);
    return doc.toObject();
  }
  const fallbackDoc = { _id: String(Date.now()), createdAt: new Date().toISOString(), ...record };
  inMemoryHistory.unshift(fallbackDoc);
  if (inMemoryHistory.length > 20) inMemoryHistory.pop();
  return fallbackDoc;
}

// POST /api/backtest - Run backtest with uploaded CSV or default sample CSV
router.post('/', upload.single('file'), async (req, res) => {
  try {
    const config = parseConfig(req.body);
    if (config.fastPeriod >= config.slowPeriod) {
      return res.status(400).json({ error: 'Fast MA period must be smaller than Slow MA period.' });
    }

    let csvContent;
    let fileName = 'market_data.csv';

    if (req.file) {
      csvContent = req.file.buffer.toString('utf8');
      fileName = req.file.originalname;
    } else if (fs.existsSync(SAMPLE_CSV_PATH)) {
      csvContent = fs.readFileSync(SAMPLE_CSV_PATH, 'utf8');
    } else {
      return res.status(400).json({ error: 'No CSV file provided and default sample not found.' });
    }

    const report = executePipeline(csvContent, config);
    const saved = await saveRun({ fileName, config, ...report });

    res.json({ id: saved._id, fileName, config, ...report });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/backtest/compare - Compare multiple SMA parameter configurations side-by-side
router.post('/compare', upload.single('file'), (req, res) => {
  try {
    const baseConfig = parseConfig(req.body);
    const csvContent = req.file
      ? req.file.buffer.toString('utf8')
      : fs.readFileSync(SAMPLE_CSV_PATH, 'utf8');

    const presets = [
      { label: 'Fast (5 / 20)', fastPeriod: 5, slowPeriod: 20 },
      { label: 'Medium (8 / 21)', fastPeriod: 8, slowPeriod: 21 },
      { label: 'Slow (10 / 30)', fastPeriod: 10, slowPeriod: 30 },
    ];

    const comparisons = presets.map((preset) => {
      const cfg = { ...baseConfig, fastPeriod: preset.fastPeriod, slowPeriod: preset.slowPeriod };
      const report = executePipeline(csvContent, cfg);
      return {
        label: preset.label,
        fastPeriod: preset.fastPeriod,
        slowPeriod: preset.slowPeriod,
        ...report.summary,
      };
    });

    res.json({ comparisons });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/backtest/history - Fetch recent runs
router.get('/history', async (_req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const runs = await BacktestRun.find().sort({ createdAt: -1 }).limit(15).lean();
      return res.json({ runs });
    }
    res.json({ runs: inMemoryHistory });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;