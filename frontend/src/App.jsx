import { useEffect, useState } from 'react';
import { LineChart, AlertTriangle } from 'lucide-react';
import ConfigForm from './components/ConfigForm';
import MetricsCards from './components/MetricsCards';
import EquityChart from './components/EquityChart';
import TradeTable from './components/TradeTable';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/backtest';
export default function App() {
  const [report, setReport] = useState(null);
  const [comparisons, setComparisons] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runBacktest = async (formData = new FormData()) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(API_BASE, { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run backtest');
      setReport(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const runComparison = async (formData = new FormData()) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/compare`, { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to compare strategies');
      setComparisons(data.comparisons);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runBacktest();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
              <LineChart className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight">
                SMA Crossover Backtesting Engine
              </h1>
              <p className="text-xs text-slate-400">
                1-Minute OHLCV Historical Simulator • Risk & Execution Analytics
              </p>
            </div>
          </div>
          {report?.fileName && (
            <span className="text-xs px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-400">
              Dataset: <strong className="text-slate-200">{report.fileName}</strong>
            </span>
          )}
        </header>

        <ConfigForm onRun={runBacktest} onCompare={runComparison} loading={loading} />

        {error && (
          <div className="flex items-center gap-2 bg-rose-950/60 border border-rose-800 text-rose-200 px-4 py-3 rounded-xl text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {comparisons && (
          <div className="bg-slate-900 border border-indigo-500/30 rounded-xl p-5 shadow-lg">
            <h2 className="text-base font-semibold text-indigo-300 mb-3">
              Parameter Preset Comparison (5/20 vs 8/21 vs 10/30)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase">
                    <th className="py-2 px-3">Preset</th>
                    <th className="py-2 px-3">Final Capital</th>
                    <th className="py-2 px-3">Net P&L</th>
                    <th className="py-2 px-3">Win Rate</th>
                    <th className="py-2 px-3">Trades</th>
                    <th className="py-2 px-3">Max Drawdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {comparisons.map((row) => (
                    <tr key={row.label}>
                      <td className="py-2 px-3 font-medium text-slate-200">{row.label}</td>
                      <td className="py-2 px-3">₹{row.finalCapital.toLocaleString('en-IN')}</td>
                      <td
                        className={`py-2 px-3 font-semibold ${
                          row.netPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.netPnL >= 0 ? '+' : ''}₹{row.netPnL.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3">{row.winRate}%</td>
                      <td className="py-2 px-3">{row.totalTrades}</td>
                      <td className="py-2 px-3 text-rose-400">{row.maxDrawdownPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {report && (
          <>
            <MetricsCards summary={report.summary} />
            <EquityChart equityCurve={report.equityCurve} />
            <TradeTable trades={report.trades} />

            {report.dataLogs?.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-400">
                <p className="font-semibold text-slate-300 mb-1">
                  Data Sanitization Log ({report.dataLogs.length} records handled):
                </p>
                <ul className="list-disc list-inside space-y-0.5">
                  {report.dataLogs.map((log, i) => (
                    <li key={i}>{log}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}