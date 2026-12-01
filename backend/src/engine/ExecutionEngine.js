import { DEFAULT_CONFIG } from '../config/defaults.js';

export class ExecutionEngine {
  constructor(config = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  run(candles, signals) {
    let cash = this.config.initialCapital;
    let position = null;
    let pendingSignal = null;
    const trades = [];
    const equityCurve = [];

    for (let i = 0; i < candles.length; i++) {
      const candle = candles[i];

      // 1. Execute queued t-1 signal at current candle's Open
      if (pendingSignal === 'BUY' && !position) {
        const maxBudget = cash * this.config.maxAllocationPct;
        const entryPrice = candle.open;
        const quantity = maxBudget / (entryPrice * (1 + this.config.transactionFeePct));

        if (quantity > 0 && maxBudget > 0) {
          const entryCost = quantity * entryPrice;
          const entryFee = entryCost * this.config.transactionFeePct;
          cash -= entryCost + entryFee;

          position = {
            entryTime: candle.timestamp,
            entryPrice,
            quantity,
            entryFee,
            stopLossPrice: entryPrice * (1 - this.config.stopLossPct),
            takeProfitPrice: entryPrice * (1 + this.config.takeProfitPct),
          };
        }
      } else if (pendingSignal === 'SELL' && position) {
        this.#closePosition(position, candle.timestamp, candle.open, 'SIGNAL_SELL', trades, (net) => {
          cash += net;
        });
        position = null;
      }
      pendingSignal = null;

      // 2. Check Risk Management (Opening Gaps FIRST, then Intraday High/Low)
      if (position) {
        let exitPrice = null;
        let exitReason = null;

        // Step A: Opening Gap Checks (highest priority)
        if (candle.open <= position.stopLossPrice) {
          exitPrice = candle.open;
          exitReason = 'STOP_LOSS_GAP';
        } else if (candle.open >= position.takeProfitPrice) {
          exitPrice = candle.open;
          exitReason = 'TAKE_PROFIT_GAP';
        }
        // Step B: Intraday Checks (conservative SL-first if candle touches both)
        else if (candle.low <= position.stopLossPrice) {
          exitPrice = position.stopLossPrice;
          exitReason = 'STOP_LOSS';
        } else if (candle.high >= position.takeProfitPrice) {
          exitPrice = position.takeProfitPrice;
          exitReason = 'TAKE_PROFIT';
        }

        if (exitPrice !== null) {
          this.#closePosition(position, candle.timestamp, exitPrice, exitReason, trades, (net) => {
            cash += net;
          });
          position = null;
        }
      }

      // 3. Force close any open position on the final candle
      if (i === candles.length - 1 && position) {
        this.#closePosition(position, candle.timestamp, candle.close, 'EOD_CLOSE', trades, (net) => {
          cash += net;
        });
        position = null;
      }

      // 4. Record Mark-to-Market Equity
      const positionValue = position ? position.quantity * candle.close : 0;
      equityCurve.push({
        timestamp: candle.timestamp,
        equity: Number((cash + positionValue).toFixed(2)),
        cash: Number(cash.toFixed(2)),
      });

      // 5. Queue signal generated at candle Close for t+1 Open
      if (signals[i] === 'BUY' || signals[i] === 'SELL') {
        pendingSignal = signals[i];
      }
    }

    return { finalCash: cash, trades, equityCurve };
  }

  #closePosition(position, exitTime, exitPrice, exitReason, trades, onProceeds) {
    const grossProceeds = position.quantity * exitPrice;
    const exitFee = grossProceeds * this.config.transactionFeePct;
    const netProceeds = grossProceeds - exitFee;
    const grossPnL = (exitPrice - position.entryPrice) * position.quantity;
    const totalFees = position.entryFee + exitFee;
    const netPnL = grossPnL - totalFees;

    onProceeds(netProceeds);

    trades.push({
      entryTime: position.entryTime,
      exitTime,
      entryPrice: Number(position.entryPrice.toFixed(2)),
      exitPrice: Number(exitPrice.toFixed(2)),
      quantity: Number(position.quantity.toFixed(4)),
      grossPnL: Number(grossPnL.toFixed(2)),
      totalFees: Number(totalFees.toFixed(2)),
      netPnL: Number(netPnL.toFixed(2)),
      exitReason,
    });
  }
}