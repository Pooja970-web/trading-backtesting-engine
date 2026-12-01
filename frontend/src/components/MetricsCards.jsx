import { Wallet, TrendingUp, Percent, Activity, ArrowDownRight, Coins } from 'lucide-react';

export default function MetricsCards({ summary }) {
  if (!summary) return null;

  const isProfit = summary.netPnL >= 0;

  const cards = [
    {
      label: 'Final Capital',
      value: `₹${summary.finalCapital.toLocaleString('en-IN')}`,
      sub: `Initial: ₹${summary.initialCapital.toLocaleString('en-IN')}`,
      icon: Wallet,
      color: 'text-sky-400',
    },
    {
      label: 'Net P&L',
      value: `${isProfit ? '+' : ''}₹${summary.netPnL.toLocaleString('en-IN')}`,
      sub: `Return: ${isProfit ? '+' : ''}${summary.returnPct}%`,
      icon: TrendingUp,
      color: isProfit ? 'text-emerald-400' : 'text-rose-400',
    },
    {
      label: 'Gross P&L / Fees',
      value: `₹${summary.grossPnL.toLocaleString('en-IN')}`,
      sub: `Total Fees: ₹${summary.totalFees.toLocaleString('en-IN')}`,
      icon: Coins,
      color: 'text-amber-400',
    },
    {
      label: 'Win Rate',
      value: `${summary.winRate}%`,
      sub: `${summary.profitableTrades}W / ${summary.unprofitableTrades}L`,
      icon: Percent,
      color: 'text-indigo-400',
    },
    {
      label: 'Completed Trades',
      value: summary.totalTrades,
      sub: 'Max 1 concurrent position',
      icon: Activity,
      color: 'text-purple-400',
    },
    {
      label: 'Max Drawdown',
      value: `${summary.maxDrawdownPct}%`,
      sub: `Peak drop: ₹${summary.maxDrawdownAmount.toLocaleString('en-IN')}`,
      icon: ArrowDownRight,
      color: 'text-rose-400',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-md"
          >
            <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
              <span>{c.label}</span>
              <Icon className={`w-4 h-4 ${c.color}`} />
            </div>
            <div className={`text-xl font-bold ${c.color}`}>{c.value}</div>
            <div className="text-xs text-slate-500 mt-1">{c.sub}</div>
          </div>
        );
      })}
    </div>
  );
}