import { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend
} from 'recharts';
import {
  Zap, Fuel, Car, Trash2, Droplets, Sun, Cloud, Activity, Percent, TrendingUp,
  TrendingDown, Award, Trophy, Leaf, Factory, Package, Building, Layout,
  RefreshCw, Calendar, Wifi, WifiOff, Clock, Filter, PieChart as PieIcon
} from 'lucide-react';
import { getDashboard } from '../api/dashboard';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast, ToastContainer } from '../components/Toast';

const ALL_CATEGORIES = [
  { key: 'electricity', label: 'Electricity', icon: Zap, unit: 'kWh', color: '#f59e0b', scope: 'scope_2' },
  { key: 'fuel', label: 'Fuel', icon: Fuel, unit: 'L', color: '#ef4444', scope: 'scope_1' },
  { key: 'vehicle', label: 'Vehicle', icon: Car, unit: 'km', color: '#3b82f6', scope: 'scope_1' },
  { key: 'waste', label: 'Waste', icon: Trash2, unit: 'kg', color: '#8b5cf6', scope: 'scope_3' },
  { key: 'water', label: 'Water', icon: Droplets, unit: 'L', color: '#06b6d4', scope: 'scope_3' },
  { key: 'manufacturing', label: 'Manufacturing', icon: Factory, unit: 'kg', color: '#6b7280', scope: 'scope_1' },
  { key: 'purchased_goods', label: 'Purchased Goods', icon: Package, unit: 'kg', color: '#a855f7', scope: 'scope_3' },
  { key: 'renewable_electricity', label: 'Renewable Electricity', icon: Sun, unit: 'kWh', color: '#22c55e', scope: 'scope_2' },
];

const CATEGORY_COLORS = {
  electricity: '#f59e0b', fuel: '#ef4444', vehicle: '#3b82f6', waste: '#8b5cf6',
  water: '#06b6d4', manufacturing: '#6b7280', purchased_goods: '#a855f7', renewable_electricity: '#22c55e'
};

const FILTER_OPTIONS = [
  { value: 'today', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
  { value: 'custom', label: 'Custom Range' }
];

function fmt(n, def = '—') {
  return n === null || n === undefined || Number.isNaN(n) ? def : n.toString();
}

function StatCard({ title, value, unit, icon: Icon, color = 'green', subtitle, missing = false }) {
  const colors = {
    green: 'bg-green-50 text-green-700 border-green-100',
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
    orange: 'bg-orange-50 text-orange-700 border-orange-100',
    purple: 'bg-purple-50 text-purple-700 border-purple-100',
    red: 'bg-red-50 text-red-700 border-red-100',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100',
  };
  return (
    <div className="bg-white rounded-xl border p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{title}</p>
          {subtitle && <p className="text-[10px] text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
        {Icon && <div className={`p-2 rounded-lg ${colors[color]}`}><Icon size={16} /></div>}
      </div>
      <div className="flex items-baseline gap-1">
        <p className={`text-2xl font-bold text-gray-900 ${missing ? 'text-gray-400' : ''}`}>
          {missing ? '—' : value}
        </p>
        {unit && <span className="text-xs font-normal text-gray-500">{unit}</span>}
      </div>
      {missing && <p className="text-[10px] text-amber-500 mt-1 font-medium">No data recorded</p>}
    </div>
  );
}

function SustainabilityGauge({ score, missing = false }) {
  const color = score >= 70 ? '#22c55e' : score >= 40 ? '#f59e0b' : '#ef4444';
  const circumference = 2 * Math.PI * 40;
  const strokeDashoffset = circumference - (score / 100) * circumference;
  return (
    <div className="bg-white rounded-xl border p-6 flex flex-col items-center">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Organization Sustainability Score</p>
      <svg width="110" height="110" viewBox="0 0 110 110">
        <circle cx="55" cy="55" r="40" fill="none" stroke="#e5e7eb" strokeWidth="8" />
        {!missing && (
          <circle cx="55" cy="55" r="40" fill="none" stroke={color} strokeWidth="8"
            strokeDasharray={circumference} strokeDashoffset={strokeDashoffset}
            strokeLinecap="round" transform="rotate(-90 55 55)" style={{ transition: 'stroke-dashoffset 0.5s' }}
          />
        )}
        <text x="55" y="58" textAnchor="middle" fontSize="24" fontWeight="bold" fill={missing ? '#9ca3af' : '#111827'}>
          {missing ? '—' : score}
        </text>
      </svg>
      <p className="text-sm font-semibold mt-3 text-gray-900">{missing ? 'No data' : score + '%'}</p>
    </div>
  );
}

export default function Dashboard() {
  const [period, setPeriod] = useState('month');
  const [customRange, setCustomRange] = useState({ start: '', end: '' });
  const [showCustom, setShowCustom] = useState(false);
  const [facilityId, setFacilityId] = useState('');
  const toast = useToast();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', period, customRange.start, customRange.end, facilityId],
    queryFn: () =>
      getDashboard({
        period: showCustom && customRange.start && customRange.end ? 'custom' : period,
        start_date: customRange.start || undefined,
        end_date: customRange.end || undefined,
        facility_id: facilityId || undefined
      }).then(r => r.data),
    enabled: !(showCustom && (!customRange.start || !customRange.end))
  });

  const trendData = useMemo(() => (data && data.trend) ? data.trend : [], [data]);
  const categoryTrend = useMemo(() => (data && data.category_trend) ? data.category_trend : [], [data]);
  const byCategory = useMemo(() => (data && data.by_category) ? data.by_category : {}, [data]);
  const byScope = useMemo(() => (data && data.by_scope) ? data.by_scope : { scope_1: 0, scope_2: 0, scope_3: 0 }, [data]);

  // Pie data (only categories with actual data)
  const pieData = useMemo(() => ALL_CATEGORIES.filter(c => byCategory[c.key]?.has_data).map(c => ({
    name: c.label, value: byCategory[c.key].co2e_kg, color: CATEGORY_COLORS[c.key]
  })), [byCategory]);

  // Scope data
  const scopeData = useMemo(() => [
    { name: 'Scope 1 (Direct)', value: byScope.scope_1, color: '#ef4444' },
    { name: 'Scope 2 (Indirect - Energy)', value: byScope.scope_2, color: '#f59e0b' },
    { name: 'Scope 3 (Value Chain)', value: byScope.scope_3, color: '#8b5cf6' }
  ].filter(d => d.value > 0), [byScope]);

  if (isLoading) return <LoadingSpinner fullScreen />;
  if (error) return (
    <div className="text-red-500 p-4 text-center">Failed to load dashboard. Make sure the backend is running.</div>
  );
  if (!data) return <div className="p-4 text-gray-500">Loading dashboard...</div>;

  // Comparison values
  const prevPeriod = data.previous_period;
  const prevYear = data.previous_year;

  return (
    <div className="space-y-6">
      <ToastContainer toasts={toast.toasts} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4 sm:mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Enterprise Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">
            Module 4: Carbon Tracking — {data.total_co2e.toLocaleString()} kg CO₂e tracked across {Object.keys(byCategory).filter(c => byCategory[c].has_data).length} categories
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => refetch()} className="p-2 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors" title="Refresh">
            <RefreshCw size={18} />
          </button>
          <button onClick={() => setShowCustom(!showCustom)} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
            <Filter size={16} /> Filters
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <div className="flex flex-wrap items-end gap-4 sm:gap-6">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">Time Period</span>
            <div className="flex bg-gray-100 rounded-lg p-1">
              {FILTER_OPTIONS.map(f => (
                <button
                  key={f.value}
                  onClick={() => { setPeriod(f.value); setShowCustom(false); }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    period === f.value && !showCustom
                      ? 'bg-white shadow-sm text-primary-700 border border-primary-200'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {showCustom && (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Calendar size={16} className="text-gray-400" />
                <input type="date" value={customRange.start} onChange={e => setCustomRange({ ...customRange, start: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                <span className="text-xs text-gray-400 mx-1">to</span>
                <input type="date" value={customRange.end} onChange={e => setCustomRange({ ...customRange, end: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <button onClick={() => {
                if (!customRange.start || !customRange.end) { toast.show('Select both dates', 'error'); return; }
                setPeriod('custom'); setShowCustom(false); }}
                className="bg-primary-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors">
                Apply
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-gray-600">Facility</label>
            <select value={facilityId} onChange={e => setFacilityId(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white">
              <option value="">All Facilities</option>
              {data.facility_comparison.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Primary metrics row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Carbon Emissions" value={data.total_co2e} unit="kg CO₂e" icon={Leaf} color="green" missing={!data.by_category.electricity?.has_data && data.total_co2e === 0} />
        <StatCard title="Monthly CO₂e Emissions" value={data.monthly_co2e} unit="kg CO₂e" icon={Activity} color="blue" missing={!data.by_category.electricity?.has_data} />
        <StatCard title="Annual CO₂e Emissions" value={data.annual_co2e} unit="kg CO₂e" icon={Activity} color="orange" missing={!data.by_category.electricity?.has_data} />
        <StatCard title="Electricity Consumption" value={fmt(data.electricity_consumption_kwh)} unit={data.electricity_consumption_unit} icon={Zap} color="indigo" missing={!data.electricity_has_data} subtitle="Consumption ≠ Emissions" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Fuel Consumption" value={fmt(data.fuel_consumption)} unit={data.fuel_consumption_unit} icon={Fuel} color="red" missing={!data.fuel_has_data} subtitle="Stationary fuel (Scope 1)" />
        <StatCard title="Vehicle Emissions" value={fmt(byCategory.vehicle?.co2e_kg)} unit="kg CO₂e" icon={Car} color="blue" missing={!byCategory.vehicle?.has_data} subtitle={byCategory.vehicle?.has_data ? `${byCategory.vehicle.raw_value} km` : ''} />
        <StatCard title="Waste Emissions" value={fmt(byCategory.waste?.co2e_kg)} unit="kg CO₂e" icon={Trash2} color="purple" missing={!byCategory.waste?.has_data} subtitle={byCategory.waste?.has_data ? `${byCategory.waste.raw_value} kg` : ''} />
        <StatCard title="Water Emissions" value={fmt(byCategory.water?.co2e_kg)} unit="kg CO₂e" icon={Droplets} color="cyan" missing={!byCategory.water?.has_data} subtitle={byCategory.water?.has_data ? `${byCategory.water.raw_value} L` : ''} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Renewable Energy Usage" value={data.renewable_energy_usage !== null ? data.renewable_energy_usage : '—'} unit="%" icon={Sun} color="green" missing={data.renewable_energy_usage === null} subtitle="Share of total electricity" />
        <StatCard title="Carbon Reduction %" value={data.carbon_reduction_pct !== null ? data.carbon_reduction_pct : '—'} unit="%" icon={Percent} color="green" missing={data.carbon_reduction_pct === null} subtitle="vs baseline year" />
        <StatCard title="Monthly Target Progress" value={data.monthly_target_progress?.progress_pct ?? '—'} unit="%" icon={TrendingUp} color="blue" missing={!data.monthly_target_progress} subtitle={data.monthly_target_progress ? `Target: ${data.monthly_target_progress.target_co2e} kg` : 'No target set'} />
        <SustainabilityGauge score={data.sustainability_score} missing={data.sustainability_score === 0 && !data.by_category.electricity?.has_data} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Highest Emission Source" value={data.highest_emission_source?.category ? data.highest_emission_source.category.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : '—'} unit="kg CO₂e" icon={PieIcon} color="orange" missing={!data.highest_emission_source} subtitle={data.highest_emission_source ? data.highest_emission_source.co2e_kg.toFixed(2) : ''} />
        <StatCard title="Leaderboard Rank" value={data.leaderboard_rank?.rank ?? '—'} unit={`of ${data.leaderboard_rank?.total_users ?? 0}`} icon={Trophy} color="purple" missing={!data.leaderboard_rank} subtitle="Lower emissions = better rank" />
        <StatCard title="Previous Period" value={fmt(prevPeriod.total_co2e)} unit="kg CO₂e" icon={TrendingDown} color="gray" missing={prevPeriod.total_co2e === 0 && !data.by_category.electricity?.has_data} subtitle={prevPeriod.change_pct !== null ? `${prevPeriod.change_pct >= 0 ? '+' : ''}${prevPeriod.change_pct}%` : 'N/A'} />
        <StatCard title="Previous Year" value={fmt(prevYear.total_co2e)} unit="kg CO₂e" icon={TrendingDown} color="gray" missing={prevYear.total_co2e === 0 && !data.by_category.electricity?.has_data} subtitle={prevYear.change_pct !== null ? `${prevYear.change_pct >= 0 ? '+' : ''}${prevYear.change_pct}%` : 'N/A'} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend chart */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">Emissions Trend</h3>
            <span className="text-xs text-gray-400">{data.date_range.start} → {data.date_range.end}</span>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => `${v} kg CO₂e`} />
              <Line type="monotone" dataKey="co2e" stroke="#16a34a" strokeWidth={2} dot={true} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
          <p className="text-xs text-gray-500 mt-2">Daily CO₂e emissions over the selected period.</p>
        </div>

        {/* Category-wise comparison */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">Category-wise CO₂e</h3>
          </div>
          <div className="space-y-3">
            {ALL_CATEGORIES.map(cat => {
              const d = byCategory[cat.key];
              const hasData = d?.has_data;
              const value = hasData ? d.co2e_kg : 0;
              return (
                <div key={cat.key} className="border border-gray-100 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded-md ${CATEGORY_COLORS[cat.key]}20`}><cat.icon size={14} style={{ color: CATEGORY_COLORS[cat.key] }} /></div>
                      <span className="text-sm font-medium text-gray-700 capitalize">{cat.label}</span>
                    </div>
                    <span className={`text-sm font-bold ${hasData ? 'text-gray-900' : 'text-gray-400'}`}>
                      {hasData ? value.toFixed(2) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-gray-500 uppercase">{cat.unit}</span>
                    {hasData && <span className="text-xs text-gray-500 ml-auto">{d.count} entr{(d.count === 1 ? 'y' : 'ies')}</span>}
                    {!hasData && <span className="text-xs text-amber-500 ml-auto">No data</span>}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-gray-500 mt-3">• = missing data (no records), 0 = zero emissions recorded</p>
        </div>
      </div>

      {/* Scope breakdown + Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Scope 1 / 2 / 3 Breakdown</h3>
          {scopeData.length > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={scopeData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={4} dataKey="value">
                  {scopeData.map((entry, i) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(v) => `${v} kg CO₂e`} />
                <Legend verticalAlign="top" align="center" />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-gray-400 text-sm">
              No scope data available yet.
            </div>
          )}
          <div className="mt-4 space-y-2">
            {['scope_1', 'scope_2', 'scope_3'].map(s => {
              const label = s === 'scope_1' ? 'Scope 1 (Direct)' : s === 'scope_2' ? 'Scope 2 (Indirect Energy)' : 'Scope 3 (Value Chain)';
              return (
                <div key={s} className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: s === 'scope_1' ? '#ef4444' : s === 'scope_2' ? '#f59e0b' : '#8b5cf6' }}></span>
                  <span>{label}: <span className="font-semibold text-gray-900">{byScope[s]?.toFixed(2) ?? 0}</span> kg CO₂e</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category pie */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Emission Distribution</h3>
          {pieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={3} dataKey="value">
                  {pieData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(v) => `${v} kg CO₂e`} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-gray-400 text-sm">
              No emissions data yet. Start tracking!
            </div>
          )}
        </div>
      </div>

      {/* Comparison charts: Previous period & Previous year */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Previous Period Comparison</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-xs text-gray-500">Current Period</p>
              <p className="text-2xl font-bold text-gray-900">{data.total_co2e.toFixed(2)} kg</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-xs text-gray-500">Previous Period</p>
              <p className="text-2xl font-bold text-gray-900">{prevPeriod.total_co2e.toFixed(2)} kg</p>
            </div>
          </div>
          <div className="mt-4 p-3 rounded-lg" style={{ backgroundColor: prevPeriod.change_pct !== null && prevPeriod.change_pct < 0 ? '#dcfce7' : '#fef2f2' }}>
            <p className="text-sm font-medium" style={{ color: prevPeriod.change_pct !== null && prevPeriod.change_pct < 0 ? '#15803d' : '#991b1b' }}>
              {prevPeriod.change_pct !== null ? (prevPeriod.change_pct >= 0 ? '▲' : '▼') + Math.abs(prevPeriod.change_pct).toFixed(1) + '%' : 'No data'}
              <span className="text-xs text-gray-500 ml-2">vs previous period</span>
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Previous Year Comparison</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-xs text-gray-500">Current Period</p>
              <p className="text-2xl font-bold text-gray-900">{data.total_co2e.toFixed(2)} kg</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-xs text-gray-500">Same Period Last Year</p>
              <p className="text-2xl font-bold text-gray-900">{prevYear.total_co2e.toFixed(2)} kg</p>
            </div>
          </div>
          <div className="mt-4 p-3 rounded-lg" style={{ backgroundColor: prevYear.change_pct !== null && prevYear.change_pct < 0 ? '#dcfce7' : '#fef2f2' }}>
            <p className="text-sm font-medium" style={{ color: prevYear.change_pct !== null && prevYear.change_pct < 0 ? '#15803d' : '#991b1b' }}>
              {prevYear.change_pct !== null ? (prevYear.change_pct >= 0 ? '▲' : '▼') + Math.abs(prevYear.change_pct).toFixed(1) + '%' : 'No data'}
              <span className="text-xs text-gray-500 ml-2">vs last year</span>
            </p>
          </div>
        </div>
      </div>

      {/* Facility-wise comparison */}
      {data.facility_comparison && data.facility_comparison.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">Facility-wise Comparison</h3>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data.facility_comparison}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => `${v} kg CO₂e`} />
              <Bar dataKey="co2e_kg" radius={[4,4,0,0]} fill="#16a34a" />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-3 text-xs text-gray-500">CO₂e emissions by facility for the selected period.</div>
        </div>
      )}

      {/* AI Recommendations */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-700">AI Recommendations</h3>
        </div>
        {data.recommendations && data.recommendations.length > 0 && data.recommendations[0]?.suggestion ? (
          <div className="bg-amber-50 border border-amber-100 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <LightBulb className="text-amber-600 mt-0.5" size={18} />
              <div>
                <p className="text-sm font-semibold text-amber-900 mb-1">
                  Focus: {data.recommendations[0].category.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                </p>
                <p className="text-sm text-amber-800">{data.recommendations[0].suggestion}</p>
                {data.recommendations[0].estimated_saving_kg > 0 && (
                  <p className="text-xs text-amber-700 mt-2 font-medium">💚 Estimated saving: {data.recommendations[0].estimated_saving_kg} kg CO₂e</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-6 text-gray-400 text-sm">
            <Leaf size={32} className="mx-auto mb-2 opacity-30" />
            Log more data to get AI-powered recommendations.
          </div>
        )}
      </div>

      {/* IoT Status */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-700">IoT Device Connection Status</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-xs text-gray-500">Total Devices</p>
            <p className="text-2xl font-bold text-gray-900">{data.iot_status.total_devices}</p>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-xs text-gray-500">Active Devices</p>
            <p className={`text-2xl font-bold ${data.iot_status.active_devices > 0 ? 'text-green-600' : 'text-gray-900'}`}>{data.iot_status.active_devices}</p>
          </div>
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-xs text-gray-500">Last Synchronization</p>
            <p className="text-2xl font-bold text-gray-900 truncate max-w-xs">{data.iot_status.last_sync ? new Date(data.iot_status.last_sync).toLocaleString() : '—'}</p>
            <p className="text-[10px] text-gray-400 mt-1">{data.iot_status.last_sync ? 'Synced' : 'Never synced'}</p>
          </div>
        </div>
        <div className="mt-4">
          {data.iot_status.devices.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Device</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Type</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Status</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {data.iot_status.devices.map(d => (
                    <tr key={d.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-2 font-mono text-gray-800">{d.device_code}</td>
                      <td className="py-2 text-gray-600 capitalize">{d.type}</td>
                      <td className="py-2">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                          d.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                        }`}>
                          {d.status === 'active' ? <Wifi size={12} /> : <WifiOff size={12} />}
                          {d.status === 'active' ? 'Active' : 'Pending'}
                        </span>
                      </td>
                      <td className="py-2 text-gray-600">{d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : 'Never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-6 text-gray-400 text-sm">No IoT devices registered.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function LightBulb(props) {
  return <span {...props} style={{ display: 'inline-block', verticalAlign: 'middle' }}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 15.31A5 5 0 0 0 12 3c-.76 0-1.49.2-2.12.57L11 5H3c-.55 0-1 .45-1 1V7c0 1.1.89 2 1.9 2.18c.82.16 1.48.82 1.78 1.64l1.58 5.52A3 3 0 0 0 8.92 20H15a3 3 0 0 0 2.9-2.85l1.58-5.52A3 3 0 0 0 19 15c0-.9-.23-1.75-.64-2.48c-.21-.38-.44-.74-.74-1c-.3-.26-.64-.52-1.02-.71c-.38-.19-.79-.38-1.24-.55z"/><path d="M11 13h2"/><path d="M11 17h2"/></svg>
  </span>;
}
