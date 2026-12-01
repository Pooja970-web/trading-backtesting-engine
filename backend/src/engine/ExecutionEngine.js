import { DEFAULT_CONFIG } from '../config/defaults.js';

export class ExecutionEngine {
  constructor(config = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  run(candles, signals) {
    let cash = this.config.initialCapital;
    let position = null; // { entryTime, entryPrice, quantity, entryFee, stopLossPrice, takeProfitPrice }
    let pendingSignal = null; // Signal generated at t-1 to execute at t's Open
    const trades = [];
    const equityCurve = [];

    for (let i = 0; i < candles.length; i++) {
      const candle = candles[i];

      // 1. Execute any pending signal from previous candle (t-1) at current candle's Open
      if (pendingSignal === 'BUY' && !position) {
        const execPrice = candle.open;
        const maxBudget = cash * this.config.maxAllocationPct;
        // Ensure total outlay (shares * price + entryFee) does not exceed 20% of available cash
        const quantity = maxBudget / (execPrice * (1 + this.config.transactionFeePct));
        const grossCost = quantity * execPrice;
        const entryFee = grossCost * this.config.transactionFeePct;

        if (quantity > 0 && cash >= grossCost + entryFee) {
          cash -= grossCost + entryFee;
          position = {
            entryTime: candle.timestamp,
            entryPrice: execPrice,
            quantity,
            entryFee,
            stopLossPrice: execPrice * (1 - this.config.stopLossPct),
            takeProfitPrice: execPrice * (1 + this.config.takeProfitPct),
          };
        }
      } else if (pendingSignal === 'SELL' && position) {
        const trade = this._closePosition(position, candle.timestamp, candle.open, 'SIGNAL');
        cash += trade.netProceeds;
        trades.push(trade);
        position = null;
      }

      pendingSignal = null;

      // 2. Check intraday Stop Loss / Take Profit if a position is currently open
      if (position) {
        // Policy for gaps & dual-touch candles:
        // - If candle gaps below SL at Open, fill at Open; if Low breaches SL, fill at SL.
        // - Conservative assumption: if a single candle touches both SL and TP, SL triggers first.
        if (candle.open <= position.stopLossPrice) {
          const trade = this._closePosition(position, candle.timestamp, candle.open, 'STOP_LOSS_GAP');
          cash += trade.netProceeds;
          trades.push(trade);
          position = null;
        } else if (candle.low <= position.stopLossPrice) {
          const trade = this._closePosition(position, candle.timestamp, position.stopLossPrice, 'STOP_LOSS');
          cash += trade.netProceeds;
          trades.push(trade);
          position = null;
        } else if (candle.open >= position.takeProfitPrice) {
          const trade = this._closePosition(position, candle.timestamp, candle.open, 'TAKE_PROFIT_GAP');
          cash += trade.netProceeds;
          trades.push(trade);
          position = null;
        } else if (candle.high >= position.takeProfitPrice) {
          const trade = this._closePosition(position, candle.timestamp, position.takeProfitPrice, 'TAKE_PROFIT');
          cash += trade.netProceeds;
          trades.push(trade);
          position = null;
        }
      }

      // 3. Force-close any remaining open position on the final candle's Close
      const isLastCandle = i === candles.length - 1;
      if (isLastCandle && position) {
        const trade = this._closePosition(position, candle.timestamp, candle.close, 'EOD_CLOSE');
        cash += trade.netProceeds;
        trades.push(trade);
        position = null;
      }

      // 4. Queue signal generated at candle t for execution at candle t+1 Open
      if (!isLastCandle) {
        const signal = signals[i];
        if (signal === 'BUY' && !position) {
          pendingSignal = 'BUY';
        } else if (signal === 'SELL' && position) {
          pendingSignal = 'SELL';
        }
      }

      // 5. Record mark-to-market portfolio equity at candle close
      const unrealizedValue = position ? position.quantity * candle.close : 0;
      equityCurve.push({
        timestamp: candle.timestamp,
        equity: Number((cash + unrealizedValue).toFixed(2)),
        close: candle.close,
        fastMA: candle.fastMA,
        slowMA: candle.slowMA,
      });
    }

    return {
      finalCash: Number(cash.toFixed(2)),
      trades,
      equityCurve,
    };
  }

  _closePosition(position, exitTime, exitPrice, exitReason) {
    const grossExitValue = position.quantity * exitPrice;
    const exitFee = grossExitValue * this.config.transactionFeePct;
    const netProceeds = grossExitValue - exitFee;

    const grossEntryValue = position.quantity * position.entryPrice;
    const grossPnL = grossExitValue - grossEntryValue;
    const totalFees = position.entryFee + exitFee;
    const netPnL = grossPnL - totalFees;

    return {
      entryTime: position.entryTime,
      exitTime,
      entryPrice: Number(position.entryPrice.toFixed(4)),
      exitPrice: Number(exitPrice.toFixed(4)),
      quantity: Number(position.quantity.toFixed(6)),
      grossPnL: Number(grossPnL.toFixed(2)),
      totalFees: Number(totalFees.toFixed(2)),
      netPnL: Number(netPnL.toFixed(2)),
      netProceeds,
      exitReason,
    };
  }
}