import mongoose from 'mongoose';

const backtestRunSchema = new mongoose.Schema(
  {
    strategyName: { type: String, default: 'SMA_CROSSOVER' },
    fileName: { type: String, default: 'market_data.csv' },
    config: { type: Object, required: true },
    summary: { type: Object, required: true },
    trades: { type: Array, default: [] },
    equityCurve: { type: Array, default: [] },
    dataLogs: { type: Array, default: [] },
  },
  { timestamps: true }
);

export const BacktestRun = mongoose.model('BacktestRun', backtestRunSchema);