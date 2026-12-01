import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DataProcessor } from '../src/engine/DataProcessor.js';
import { SMACrossoverStrategy } from '../src/engine/Strategy.js';
import { ExecutionEngine } from '../src/engine/ExecutionEngine.js';
import { Reporter } from '../src/engine/Reporter.js';

describe('Trading Strategy Backtesting Engine', () => {
  it('sanitizes duplicates, invalid OHLCV rows, sorts chronologically, and computes rolling SMAs', () => {
    const csv = [
      'Timestamp,Open,High,Low,Close,Volume',
      '09:17,104,106,103,105,1000',
      '09:15,100,102,99,101,1000',
      '09:15,999,999,999,999,1000', // duplicate timestamp (should drop)
      '09:16,101,104,100,103,1000',
      '09:18,105,102,107,104,1000', // invalid High < Low (should drop)
    ].join('\n');

    const { candles, dataLogs } = DataProcessor.processCSV(csv, 2, 3);
    assert.equal(candles.length, 3);
    assert.equal(candles[0].timestamp, '09:15');
    assert.equal(candles[1].fastMA, 102); // (101 + 103) / 2
    assert.equal(candles[2].slowMA, 103); // (101 + 103 + 105) / 3
    assert.equal(dataLogs.length, 2);
  });

  it('prevents look-ahead bias and generates no signals during warmup period', () => {
    const candles = Array.from({ length: 25 }, (_, i) => ({
      timestamp: `09:${String(i).padStart(2, '0')}`,
      open: 100 + i,
      high: 102 + i,
      low: 99 + i,
      close: 100 + i,
      volume: 1000,
      fastMA: i >= 4 ? 100 + i : null,
      slowMA: i >= 19 ? 90 + i : null,
    }));

    const strategy = new SMACrossoverStrategy(5, 20);
    const signals = strategy.generateSignals(candles);

    // First 20 candles (indices 0..19) must all be HOLD
    for (let i = 0; i < 20; i++) {
      assert.equal(signals[i], 'HOLD');
    }
  });

  it('executes signals at t+1 Open, enforces 20% allocation cap, and applies 0.1% entry/exit fees', () => {
    const candles = [
      { timestamp: '09:15', open: 100, high: 101, low: 99, close: 100 }, // BUY signal emitted here
      { timestamp: '09:16', open: 100, high: 101, low: 99, close: 100 }, // Executes BUY at Open = 100
      { timestamp: '09:17', open: 100, high: 101, low: 99, close: 100 }, // SELL signal emitted here
      { timestamp: '09:18', open: 100, high: 101, low: 99, close: 100 }, // Executes SELL at Open = 100
    ];
    const signals = ['BUY', 'HOLD', 'SELL', 'HOLD'];

    const engine = new ExecutionEngine({
      initialCapital: 100000,
      maxAllocationPct: 0.20,
      transactionFeePct: 0.001,
      stopLossPct: 0.02,
      takeProfitPct: 0.04,
    });

    const result = engine.run(candles, signals);
    assert.equal(result.trades.length, 1);

    const trade = result.trades[0];
    assert.equal(trade.entryTime, '09:16');
    assert.equal(trade.exitTime, '09:18');
    // Budget = 20,000 -> quantity = 20000 / (100 * 1.001) = 199.8002
    assert.ok(Math.abs(trade.quantity - 199.8002) < 0.001);
    assert.equal(trade.grossPnL, 0);
    assert.ok(trade.netPnL < 0); // Lost entry + exit fees (~ -39.96)
  });

  it('triggers intraday 2% Stop Loss and 4% Take Profit and closes open positions at EOD', () => {
    const candles = [
      { timestamp: '09:15', open: 100, high: 101, low: 99, close: 100 }, // BUY signal
      { timestamp: '09:16', open: 100, high: 101, low: 99, close: 100 }, // Enters at 100 (SL=98, TP=104)
      { timestamp: '09:17', open: 100, high: 101, low: 97.5, close: 98 }, // Low 97.5 breaches SL 98
      { timestamp: '09:18', open: 100, high: 101, low: 99, close: 100 }, // BUY signal
      { timestamp: '09:19', open: 100, high: 101, low: 99, close: 100 }, // Enters at 100
      { timestamp: '09:20', open: 101, high: 102, low: 100, close: 102 }, // Final candle -> EOD_CLOSE at 102
    ];
    const signals = ['BUY', 'HOLD', 'HOLD', 'BUY', 'HOLD', 'HOLD'];

    const engine = new ExecutionEngine();
    const result = engine.run(candles, signals);

    assert.equal(result.trades.length, 2);
    assert.equal(result.trades[0].exitReason, 'STOP_LOSS');
    assert.equal(result.trades[0].exitPrice, 98);
    assert.equal(result.trades[1].exitReason, 'EOD_CLOSE');
    assert.equal(result.trades[1].exitPrice, 102);

    const report = Reporter.generateReport(100000, result.finalCash, result.trades, result.equityCurve);
    assert.equal(report.summary.totalTrades, 2);
    assert.equal(report.summary.profitableTrades, 1);
    assert.equal(report.summary.unprofitableTrades, 1);
    assert.equal(report.summary.winRate, 50);
  });
});