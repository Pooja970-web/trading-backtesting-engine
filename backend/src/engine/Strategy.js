export class TradingStrategy {
  generateSignals(candles) {
    throw new Error('generateSignals() must be implemented by concrete strategy.');
  }
}

export class SMACrossoverStrategy extends TradingStrategy {
  constructor(fastPeriod = 5, slowPeriod = 20) {
    super();
    this.fastPeriod = fastPeriod;
    this.slowPeriod = slowPeriod;
  }

  /**
   * Generates 'BUY', 'SELL', or 'HOLD' signals strictly without future look-ahead.
   * No signals are emitted until slowPeriod candles are available.
   */
  generateSignals(candles) {
    return candles.map((curr, idx) => {
      // Need at least slowPeriod candles AND a previous candle with valid slowMA to detect crossover
      if (idx < this.slowPeriod || curr.fastMA === null || curr.slowMA === null) {
        return 'HOLD';
      }

      const prev = candles[idx - 1];
      if (prev.fastMA === null || prev.slowMA === null) {
        return 'HOLD';
      }

      // Bullish crossover: Fast MA crosses above Slow MA
      if (prev.fastMA <= prev.slowMA && curr.fastMA > curr.slowMA) {
        return 'BUY';
      }

      // Bearish crossover: Fast MA crosses below Slow MA
      if (prev.fastMA >= prev.slowMA && curr.fastMA < curr.slowMA) {
        return 'SELL';
      }

      return 'HOLD';
    });
  }
}