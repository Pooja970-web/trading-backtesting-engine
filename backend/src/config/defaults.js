export const DEFAULT_CONFIG = {
  initialCapital: 100000,    // INR 100,000
  maxAllocationPct: 0.20,    // 20% of available cash per trade
  transactionFeePct: 0.001,  // 0.1% fee on both entry and exit
  stopLossPct: 0.02,         // 2% below entry price
  takeProfitPct: 0.04,       // 4% above entry price
  fastPeriod: 5,             // 5-period fast moving average
  slowPeriod: 20,            // 20-period slow moving average
};