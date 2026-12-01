export class Reporter {
  static generateReport(initialCapital, finalCapital, trades, equityCurve, dataLogs = []) {
    const totalTrades = trades.length;
    const profitableTrades = trades.filter((t) => t.netPnL > 0).length;
    const unprofitableTrades = trades.filter((t) => t.netPnL <= 0).length;
    const winRate = totalTrades > 0 ? Number(((profitableTrades / totalTrades) * 100).toFixed(2)) : 0;

    const grossPnL = Number(trades.reduce((sum, t) => sum + t.grossPnL, 0).toFixed(2));
    const totalFees = Number(trades.reduce((sum, t) => sum + t.totalFees, 0).toFixed(2));
    const netPnL = Number((finalCapital - initialCapital).toFixed(2));
    const returnPct = Number(((netPnL / initialCapital) * 100).toFixed(2));

    // Calculate Maximum Drawdown (peak-to-trough percentage drop in portfolio equity)
    let peakEquity = initialCapital;
    let maxDrawdownPct = 0;
    let maxDrawdownAmount = 0;

    for (const point of equityCurve) {
      if (point.equity > peakEquity) {
        peakEquity = point.equity;
      }
      const drawdownAmount = peakEquity - point.equity;
      const drawdownPct = peakEquity > 0 ? (drawdownAmount / peakEquity) * 100 : 0;

      if (drawdownPct > maxDrawdownPct) {
        maxDrawdownPct = drawdownPct;
        maxDrawdownAmount = drawdownAmount;
      }
    }

    return {
      summary: {
        initialCapital: Number(initialCapital.toFixed(2)),
        finalCapital: Number(finalCapital.toFixed(2)),
        totalTrades,
        profitableTrades,
        unprofitableTrades,
        winRate,
        grossPnL,
        totalFees,
        netPnL,
        returnPct,
        maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
        maxDrawdownAmount: Number(maxDrawdownAmount.toFixed(2)),
      },
      trades: trades.map(({ netProceeds, ...cleanTrade }) => cleanTrade),
      equityCurve,
      dataLogs,
    };
  }
}