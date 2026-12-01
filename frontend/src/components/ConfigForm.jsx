import { useState } from 'react';
import { Play, Upload, Sliders, Layers } from 'lucide-react';

export default function ConfigForm({ onRun, onCompare, loading }) {
  const [file, setFile] = useState(null);
  const [config, setConfig] = useState({
    initialCapital: 100000,
    fastPeriod: 5,
    slowPeriod: 20,
    maxAllocationPct: 20,
    transactionFeePct: 0.1,
    stopLossPct: 2,
    takeProfitPct: 4,
  });

  const handleChange = (e) => {
    setConfig({ ...config, [e.target.name]: e.target.value });
  };

  const buildFormData = () => {
    const formData = new FormData();
    if (file) formData.append('file', file);
    formData.append('initialCapital', Number(config.initialCapital));
    formData.append('fastPeriod', Number(config.fastPeriod));
    formData.append('slowPeriod', Number(config.slowPeriod));
    formData.append('maxAllocationPct', Number(config.maxAllocationPct) / 100);
    formData.append('transactionFeePct', Number(config.transactionFeePct) / 100);
    formData.append('stopLossPct', Number(config.stopLossPct) / 100);
    formData.append('takeProfitPct', Number(config.takeProfitPct) / 100);
    return formData;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onRun(buildFormData());
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2 text-slate-100 font-semibold">
          <Sliders className="w-5 h-5 text-emerald-400" />
          <span>Strategy & Risk Parameters</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm rounded-lg cursor-pointer border border-slate-700 transition">
            <Upload className="w-4 h-4 text-sky-400" />
            <span>{file ? file.name : 'Upload CSV (Optional)'}</span>
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>

          <button
            type="button"
            disabled={loading}
            onClick={() => onCompare(buildFormData())}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            <span>Compare Presets</span>
          </button>

          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{loading ? 'Running...' : file ? 'Run Backtest' : 'Run Sample Data'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Initial Capital (₹)', name: 'initialCapital', step: '1000' },
          { label: 'Fast SMA', name: 'fastPeriod', step: '1' },
          { label: 'Slow SMA', name: 'slowPeriod', step: '1' },
          { label: 'Allocation (%)', name: 'maxAllocationPct', step: '1' },
          { label: 'Fee / Trade (%)', name: 'transactionFeePct', step: '0.05' },
          { label: 'Stop Loss (%)', name: 'stopLossPct', step: '0.5' },
          { label: 'Take Profit (%)', name: 'takeProfitPct', step: '0.5' },
        ].map((field) => (
          <div key={field.name} className="flex flex-col gap-1">
            <label className="text-xs text-slate-400">{field.label}</label>
            <input
              type="number"
              name={field.name}
              step={field.step}
              value={config[field.name]}
              onChange={handleChange}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
        ))}
      </div>
    </form>
  );
}