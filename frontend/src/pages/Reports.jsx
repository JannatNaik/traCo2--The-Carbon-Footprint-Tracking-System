import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { getReport, exportCsv, exportExcel, exportPdf, getAnalyticsSuite, generateAiReportSummary } from '../api/reports';
import LoadingSpinner from '../components/LoadingSpinner';
import { Download, File, FileText, Clock, Sparkles } from 'lucide-react';

const PERIODS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' }
];
const COLORS = ['#f59e0b', '#3b82f6', '#22c55e', '#8b5cf6', '#06b6d4', '#ef4444', '#a855f7', '#6b7280'];

export default function Reports() {
  const [period, setPeriod] = useState('monthly');
  const [customRange, setCustomRange] = useState({ start: '', end: '' });
  const [showCustom, setShowCustom] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const { data: suite } = useQuery({
    queryKey: ['analytics-suite', period],
    queryFn: () => getAnalyticsSuite({ period: period === 'yearly' ? 'yearly' : 'monthly' }),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['reports', period, customRange.start, customRange.end],
    queryFn: () => getReport({ period: showCustom ? 'custom' : period, start: customRange.start || undefined, end: customRange.end || undefined }).then(r => r.data),
    enabled: !(showCustom && (!customRange.start || !customRange.end))
  });

  const handleExport = async (format) => {
    try {
      let res;
      const filename = `traco2_report_${period}_${new Date().toISOString().slice(0, 10)}`;
      if (format === 'csv') res = await exportCsv({ period, start: customRange.start || undefined, end: customRange.end || undefined });
      else if (format === 'excel') res = await exportExcel({ period, start: customRange.start || undefined, end: customRange.end || undefined });
      else if (format === 'pdf') res = await exportPdf({ period, start: customRange.start || undefined, end: customRange.end || undefined });

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filename}.${format === 'excel' ? 'xlsx' : format}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (_) {}
  };

  if (isLoading) return <LoadingSpinner fullScreen />;

  const barData = data ? Object.entries(data.by_category)
    .filter(([, v]) => v.has_data && v.co2e_kg > 0)
    .map(([name, value]) => ({ name, value: value.co2e_kg })) : [];
  const sourceData = data ? Object.entries(data.by_source).filter(([, v]) => v > 0).map(([name, value]) => ({ name, value })) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4 sm:mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">My Reports</h1>
          <p className="text-gray-500 text-sm mt-1">Detailed breakdown of your emissions with category-wise data</p>
        </div>
        <div className="flex gap-2">
          {['csv', 'excel', 'pdf'].map(fmt => (
            <button key={fmt} onClick={() => handleExport(fmt)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors border ${
                fmt === 'csv' ? 'bg-primary-600 text-white border-primary-600 hover:bg-primary-700' :
                fmt === 'excel' ? 'bg-green-600 text-white border-green-600 hover:bg-green-700' :
                'bg-red-600 text-white border-red-600 hover:bg-red-700'
              }`}>
              {fmt === 'csv' ? <File className="size=4" size={14} /> : fmt === 'excel' ? <FileText className="size=4" size={14} /> : <Clock size={14} />}
              <span className="hidden sm:inline">Export {fmt.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 mb-6 sm:mb-8 w-fit overflow-x-auto">
        {PERIODS.map(p => (
          <button key={p.value} onClick={() => { setPeriod(p.value); setShowCustom(false); }}
            className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize transition-colors ${
              period === p.value && !showCustom ? 'bg-white shadow text-primary-700' : 'text-gray-600'
            }`}>{p.label}</button>
        ))}
        <button onClick={() => setShowCustom(!showCustom)} className="px-4 py-1.5 rounded-md text-sm font-medium text-gray-600 hover:text-gray-900 border border-transparent hover:border-gray-300">
          Custom
        </button>
      </div>

      {showCustom && (
        <div className="flex items-center gap-3 mb-6 sm:mb-8">
          <label className="text-sm font-medium text-gray-600">Date Range</label>
          <input type="date" value={customRange.start} onChange={e => setCustomRange({ ...customRange, start: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          <span className="text-xs text-gray-400 mx-1">to</span>
          <input type="date" value={customRange.end} onChange={e => setCustomRange({ ...customRange, end: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        </div>
      )}

      {!data ? null : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <p className="text-sm text-gray-500">Total CO₂e</p>
              <p className="text-3xl font-bold mt-1">{data.total_co2e.toFixed(2)} <span className="text-sm font-normal text-gray-400">kg</span></p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <p className="text-sm text-gray-500">Period</p>
              <p className="text-sm font-mono mt-2 text-gray-700">{data.start} → {data.end}</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <p className="text-sm text-gray-500">Records</p>
              <p className="text-3xl font-bold mt-1">{data.records.length}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Category Breakdown</h3>
              {barData.length === 0 ? (
                <div className="flex items-center justify-center h-40 text-gray-400 text-sm">No data yet</div>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => [`${v.toFixed(2)} kg`, 'CO₂e']} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {barData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Manual vs Hardware vs IoT</h3>
              {sourceData.length === 0 ? (
                <div className="flex items-center justify-center h-40 text-gray-400 text-sm">No data yet</div>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie data={sourceData} cx="50%" cy="50%" outerRadius={80} dataKey="value">
                      {sourceData.map((_, i) => <Cell key={_} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => `${v.toFixed(2)} kg`} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Category detail table with missing-data distinction */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Category-wise Detail (Missing vs Zero)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Category</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-right">CO₂e (kg)</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-right">Raw Value</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Unit</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-center">Records</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-center">Data Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {Object.entries(data.by_category).map(([cat, d]) => (
                    <tr key={cat} className="hover:bg-gray-50">
                      <td className="py-2 text-gray-700 capitalize">{cat.replace(/_/g, ' ')}</td>
                      <td className="py-2 text-gray-800 text-right font-mono text-xs">{d.co2e_kg.toFixed(2)}</td>
                      <td className="py-2 text-gray-800 text-right text-xs">{d.raw_value.toFixed(2)}</td>
                      <td className="py-2 text-gray-500 text-xs">{d.unit || '—'}</td>
                      <td className="py-2 text-gray-500 text-center text-xs">{d.count}</td>
                      <td className="py-2 text-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                          d.has_data ? (d.co2e_kg === 0 ? 'bg-gray-100 text-gray-600' : 'bg-green-100 text-green-700') : 'bg-amber-100 text-amber-700'
                        }`}>
                          {d.has_data ? (d.co2e_kg === 0 ? 'Zero' : 'Recorded') : 'Missing'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-gray-500">
              <strong>Missing</strong> = no records in period · <strong>Zero</strong> = records exist but emissions are 0 · <strong>Recorded</strong> = actual emissions logged.
            </p>
          </div>

          {/* Module 12: Advanced Analytics & Benchmarks Suite */}
          {suite && (
            <div className="space-y-6 mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-gray-900">Analytics &amp; Benchmarks Suite</h2>
                <button
                  onClick={async () => {
                    setLoadingAi(true);
                    try {
                      const res = await generateAiReportSummary();
                      setAiSummary(res);
                    } finally {
                      setLoadingAi(false);
                    }
                  }}
                  disabled={loadingAi}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-600 text-white text-xs font-semibold rounded-lg"
                >
                  <Sparkles size={14} /> {loadingAi ? 'Summarizing...' : 'Generate AI Report Summary'}
                </button>
              </div>

              {aiSummary && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
                  <p className="text-sm font-bold text-emerald-900">{aiSummary.explanation?.title}</p>
                  <p className="text-xs text-emerald-800">{aiSummary.explanation?.summary}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl border p-4 space-y-1">
                  <p className="text-xs font-semibold text-gray-500 uppercase">Industry Benchmarks ({suite.industry_benchmarks?.industry_sector})</p>
                  <p className="text-sm">Your Score: <strong>{suite.industry_benchmarks?.my_composite_score ?? '—'}</strong> vs Avg: <strong>{suite.industry_benchmarks?.industry_avg_composite_score}</strong></p>
                  <p className="text-xs text-gray-500">Renewable: {suite.industry_benchmarks?.my_renewable_pct}% vs Industry Avg {suite.industry_benchmarks?.industry_avg_renewable_pct}%</p>
                </div>

                <div className="bg-white rounded-xl border p-4 space-y-1">
                  <p className="text-xs font-semibold text-gray-500 uppercase">Energy &amp; Renewable Stats</p>
                  <p className="text-sm">Total: <strong>{suite.energy_analytics?.total_kwh} kWh</strong> ({suite.renewable_statistics?.renewable_share_pct}% renewable)</p>
                  <p className="text-xs text-gray-500">Renewable: {suite.renewable_statistics?.renewable_kwh} kWh • Grid/Other: {suite.renewable_statistics?.non_renewable_kwh} kWh</p>
                </div>

                <div className="bg-white rounded-xl border p-4 space-y-1">
                  <p className="text-xs font-semibold text-gray-500 uppercase">Vehicle &amp; Goal Report</p>
                  <p className="text-sm">Distance: <strong>{suite.vehicle_analytics?.mobile_transport?.total_distance_km || 0} km</strong> ({suite.vehicle_analytics?.mobile_transport?.effective_km_per_liter ?? '—'} km/L)</p>
                  <p className="text-xs text-gray-500">Projects: {suite.carbon_goal_report?.projects_summary?.completed_projects || 0} completed ({suite.carbon_goal_report?.projects_summary?.total_actual_reduction_kg || 0} kg saved)</p>
                </div>
              </div>

              {suite.facility_comparison?.length > 0 && (
                <div className="bg-white rounded-xl border p-4">
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Facility Comparisons</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {suite.facility_comparison.map((f) => (
                      <div key={f.id} className="bg-gray-50 rounded-lg p-3 text-xs">
                        <p className="font-semibold text-gray-900">{f.name}</p>
                        <p className="text-gray-600">{f.co2e_kg} kg CO₂e ({f.share_pct}%)</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Records table */}
          <div className="bg-white rounded-xl border border-gray-200 p-6 mt-6 sm:mt-8">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Emission Records</h3>
            {data.records.length === 0 ? (
              <div className="text-center py-8 text-gray-400 text-sm">No records in this period.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-gray-100">
                      <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Date</th>
                      <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Category</th>
                      <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Source</th>
                      <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-right">Value</th>
                      <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-right">CO₂e (kg)</th>
                      <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Scope</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.records.map(r => (
                      <tr key={r.id} className="hover:bg-gray-50">
                        <td className="py-2 text-gray-700 font-mono text-xs">{new Date(r.recorded_at).toLocaleString()}</td>
                        <td className="py-2 text-gray-700 capitalize">{r.category}</td>
                        <td className="py-2 text-gray-600 text-xs capitalize">{r.source}</td>
                        <td className="py-2 text-gray-800 text-right font-mono text-xs">{r.value} {r.unit}</td>
                        <td className="py-2 text-gray-800 text-right font-semibold text-xs">{r.co2e_kg.toFixed(2)}</td>
                        <td className="py-2 text-gray-500 text-xs">{r.scope ? r.scope.replace('scope_', 'Scope ').toUpperCase() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
