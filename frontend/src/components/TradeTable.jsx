export default function TradeTable({ trades }) {
  if (!trades) return null;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg overflow-hidden">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-100">
          Executed Trade History ({trades.length})
        </h2>
      </div>

      {trades.length === 0 ? (
        <p className="text-sm text-slate-400 py-6 text-center">
          No trades executed for this configuration.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase">
                <th className="py-3 px-3">#</th>
                <th className="py-3 px-3">Entry Time</th>
                <th className="py-3 px-3">Exit Time</th>
                <th className="py-3 px-3">Entry Price</th>
                <th className="py-3 px-3">Exit Price</th>
                <th className="py-3 px-3">Quantity</th>
                <th className="py-3 px-3">Fees</th>
                <th className="py-3 px-3">Exit Reason</th>
                <th className="py-3 px-3 text-right">Net P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {trades.map((t, idx) => {
                const win = t.netPnL >= 0;
                return (
                  <tr key={idx} className="hover:bg-slate-800/40 transition">
                    <td className="py-2.5 px-3 text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 px-3 text-slate-200">{t.entryTime}</td>
                    <td className="py-2.5 px-3 text-slate-200">{t.exitTime}</td>
                    <td className="py-2.5 px-3 text-slate-300">₹{t.entryPrice}</td>
                    <td className="py-2.5 px-3 text-slate-300">₹{t.exitPrice}</td>
                    <td className="py-2.5 px-3 text-slate-300">{t.quantity}</td>
                    <td className="py-2.5 px-3 text-slate-400">₹{t.totalFees}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 text-xs rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                        {t.exitReason}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold ${
                        win ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {win ? '+' : ''}₹{t.netPnL}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}