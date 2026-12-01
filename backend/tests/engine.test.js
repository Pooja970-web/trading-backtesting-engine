import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DataProcessor } from '../src/engine/DataProcessor.js';
import { SMACrossoverStrategy } from '../src/engine/Strategy.js';
import { ExecutionEngine } from '../src/engine/ExecutionEngine.js';
import { Reporter } from '../src/engine/Reporter.js';

describe('Trading Strategy Backtesting Engine', () => {
  it('sorts 9:59 before 10:00 numerically and rejects invalid timestamps/OHLCV', () => {
    const csv = [
      'timestamp,open,high,low,close,volume',
      '10:00,102,103,101,102,500',
      '9:59,100,101,99,100,400',
      'invalid-time,100,101,99,100,400',
      '10:01,105,100,106,102,300', // invalid high < low
    ].join('\n');

    const { candles, dataLogs } = DataProcessor.processCSV(csv, 2, 3);
    assert.equal(candles.length, 2);
    assert.equal(candles[0].timestamp, '9:59');
    assert.equal(candles[1].timestamp, '10:00');
    assert.equal(dataLogs.length, 2);
  });

  it('retains all rows across multi-day datasets without dropping same clock times', () => {
    const csv = [
      'timestamp,open,high,low,close,volume',
      '2026-01-01 09:59,100,101,99,100,100',
      '2026-01-01 10:00,101,102,100,101,100',
      '2026-01-02 09:59,102,103,101,102,100',
      '2026-01-02 10:00,103,104,102,103,100',
    ].join('\n');

    const { candles, dataLogs } = DataProcessor.processCSV(csv, 2, 3);
    assert.equal(candles.length, 4);
    assert.equal(dataLogs.length, 0);
  });

 it('enforces warmup period and generates BUY/SELL signals only on SMA crossovers', () => {
    const closes = [12, 11, 10, 20, 5, 5];
    const csv = [
      'timestamp,open,high,low,close,volume',
      ...closes.map((c, i) => `09:${15 + i},${c},${c + 1},${c - 1},${c},100`),
    ].join('\n');

    const { candles } = DataProcessor.processCSV(csv, 2, 3);
    const strategy = new SMACrossoverStrategy(2, 3);
    const signals = strategy.generateSignals(candles);

    assert.deepEqual(signals, ['HOLD', 'HOLD', 'HOLD', 'BUY', 'HOLD', 'SELL']);
  });

  it('executes BUY at t+1 Open, caps allocation at 20%, and deducts 0.1% fees', () => {
    const engine = new ExecutionEngine({
      initialCapital: 100000,
      maxAllocationPct: 0.2,
      transactionFeePct: 0.001,
      stopLossPct: 0.05,
      takeProfitPct: 0.1,
    });

    const candles = [
      { timestamp: '09:15', open: 100, high: 101, low: 99, close: 100 },
      { timestamp: '09:16', open: 100, high: 102, low: 99, close: 100 },
      { timestamp: '09:17', open: 100, high: 102, low: 99, close: 100 },
    ];
    const signals = ['BUY', 'SELL', 'HOLD'];

    const { trades } = engine.run(candles, signals);
    assert.equal(trades.length, 1);
    assert.equal(trades[0].entryTime, '09:16');
    assert.equal(trades[0].exitTime, '09:17');
    assert.equal(trades[0].exitReason, 'SIGNAL_SELL');
    // 20,000 budget / (100 * 1.001) = 199.8002 shares; round-trip fees = 39.96
    assert.equal(trades[0].quantity, 199.8002);
    assert.equal(trades[0].totalFees, 39.96);
    assert.equal(trades[0].netPnL, -39.96);
  });

  it('triggers intraday 4% Take Profit and 2% Stop Loss accurately', () => {
    const engine = new ExecutionEngine({
      initialCapital: 100000,
      maxAllocationPct: 0.2,
      transactionFeePct: 0,
      stopLossPct: 0.02,
      takeProfitPct: 0.04,
    });

    const candles = [
      { timestamp: '09:15', open: 100, high: 100, low: 100, close: 100 },
      { timestamp: '09:16', open: 100, high: 104.5, low: 99.5, close: 104 }, // Hits 4% TP (104)
      { timestamp: '09:17', open: 100, high: 100, low: 100, close: 100 },
      { timestamp: '09:18', open: 100, high: 101, low: 97.5, close: 98 }, // Hits 2% SL (98)
    ];
    const signals = ['BUY', 'HOLD', 'BUY', 'HOLD'];

    const { trades } = engine.run(candles, signals);
    assert.equal(trades.length, 2);
    assert.equal(trades[0].exitReason, 'TAKE_PROFIT');
    assert.equal(trades[0].exitPrice, 104);
    assert.equal(trades[1].exitReason, 'STOP_LOSS');
    assert.equal(trades[1].exitPrice, 98);
  });

  it('prioritizes opening gaps over intraday bounds (gap above TP fills at Open even if low breaches SL)', () => {
    const engine = new ExecutionEngine({
      initialCapital: 100000,
      maxAllocationPct: 0.2,
      transactionFeePct: 0,
      stopLossPct: 0.02,
      takeProfitPct: 0.04,
    });

    const candles = [
      { timestamp: '09:15', open: 100, high: 100, low: 100, close: 100 },
      { timestamp: '09:16', open: 100, high: 100, low: 100, close: 100 }, // Entry at 100 (SL=98, TP=104)
      { timestamp: '09:17', open: 106, high: 107, low: 95, close: 96 }, // Opens above TP (106), then falls below SL (95)
      { timestamp: '09:18', open: 100, high: 100, low: 100, close: 100 }, // Second entry at 100
      { timestamp: '09:19', open: 95, high: 105, low: 94, close: 104 }, // Opens below SL (95), then rallies above TP
    ];
    const signals = ['BUY', 'HOLD', 'BUY', 'HOLD', 'HOLD'];

    const { trades } = engine.run(candles, signals);
    assert.equal(trades.length, 2);
    assert.equal(trades[0].exitReason, 'TAKE_PROFIT_GAP');
    assert.equal(trades[0].exitPrice, 106);
    assert.equal(trades[1].exitReason, 'STOP_LOSS_GAP');
    assert.equal(trades[1].exitPrice, 95);
  });

  it('calculates peak-to-trough Max Drawdown accurately', () => {
    const equityCurve = [
      { timestamp: '09:15', equity: 100000 },
      { timestamp: '09:16', equity: 110000 }, // Peak = 110,000
      { timestamp: '09:17', equity: 99000 }, // Drop = 11,000 -> 10.00% drawdown
      { timestamp: '09:18', equity: 105000 },
    ];

    const report = Reporter.generateReport(100000, 105000, [], equityCurve, []);
    assert.equal(report.summary.maxDrawdownAmount, 11000);
    assert.equal(report.summary.maxDrawdownPct, 10);
  });
});