import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import {
  Sparkles, Zap, Fuel, Trash2, AlertTriangle, CheckCircle2, XCircle,
  PlayCircle, Clock, FileText, Sliders, MessageSquare, Send, ShieldCheck,
  TrendingUp, Target, RefreshCw
} from 'lucide-react';
import {
  getAssistantAnalytics,
  analyzeWithAi,
  getAiRecommendations,
  updateRecommendationStatus,
  explainMonthlyReport,
  askAssistant,
  runWhatIfScenario,
} from '../api/assistant';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast, ToastContainer } from '../components/Toast';

const TABS = [
  { id: 'overview', label: 'Verified Overview', icon: TrendingUp },
  { id: 'recommendations', label: 'Recommendations', icon: Sparkles },
  { id: 'monthly', label: 'Monthly Report AI', icon: FileText },
  { id: 'whatif', label: 'What-If Scenarios', icon: Sliders },
  { id: 'qa', label: 'AI Q&A', icon: MessageSquare },
];

const PRIORITY_STYLES = {
  high: 'bg-red-50 text-red-700 border-red-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  low: 'bg-blue-50 text-blue-700 border-blue-200',
};

const DIFFICULTY_STYLES = {
  easy: 'bg-green-50 text-green-700 border-green-200',
  moderate: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  hard: 'bg-purple-50 text-purple-700 border-purple-200',
};

const STATUS_STYLES = {
  new: 'bg-gray-100 text-gray-700',
  accepted: 'bg-blue-100 text-blue-800',
  in_progress: 'bg-amber-100 text-amber-800',
  completed: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};

const STATUS_LABELS = {
  new: 'New',
  accepted: 'Accepted',
  in_progress: 'In Progress',
  completed: 'Completed',
  rejected: 'Rejected',
};

export default function AiAssistant() {
  const queryClient = useQueryClient();
  const { toasts, addToast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  // Monthly Report state
  const [selectedMonth, setSelectedMonth] = useState('');
  const [monthlyResult, setMonthlyResult] = useState(null);

  // What-If state
  const [scenarioType, setScenarioType] = useState('solar_shift');
  const [scenarioPct, setScenarioPct] = useState(25);
  const [scenarioCategory, setScenarioCategory] = useState('electricity');
  const [whatIfResult, setWhatIfResult] = useState(null);

  // Q&A state
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState([]);

  const { data: analyticsWrap, isLoading: loadingAnalytics } = useQuery({
    queryKey: ['assistant-analytics'],
    queryFn: () => getAssistantAnalytics(),
  });

  const { data: recsData, isLoading: loadingRecs } = useQuery({
    queryKey: ['assistant-recommendations', statusFilter, priorityFilter],
    queryFn: () =>
      getAiRecommendations({
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(priorityFilter ? { priority: priorityFilter } : {}),
      }),
  });

  const analyzeMut = useMutation({
    mutationFn: analyzeWithAi,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['assistant-recommendations'] });
      addToast(`Generated ${res.count} verified recommendations (${res.provider})`, 'success');
      setActiveTab('recommendations');
    },
    onError: (err) => {
      addToast(err?.response?.data?.error || 'Failed to run AI analysis', 'error');
    },
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status, user_notes }) => updateRecommendationStatus(id, { status, user_notes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assistant-recommendations'] });
      addToast('Recommendation status updated', 'success');
    },
    onError: (err) => {
      addToast(err?.response?.data?.error || 'Failed to update status', 'error');
    },
  });

  const monthlyMut = useMutation({
    mutationFn: (m) => explainMonthlyReport(m || undefined),
    onSuccess: (res) => setMonthlyResult(res),
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to explain report', 'error'),
  });

  const whatIfMut = useMutation({
    mutationFn: runWhatIfScenario,
    onSuccess: (res) => setWhatIfResult(res),
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to simulate scenario', 'error'),
  });

  const askMut = useMutation({
    mutationFn: askAssistant,
    onSuccess: (res) => {
      setQaHistory((prev) => [res, ...prev]);
      setQuestion('');
    },
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to answer question', 'error'),
  });

  if (loadingAnalytics) return <LoadingSpinner />;

  const analytics = analyticsWrap?.analytics;
  const recommendations = recsData?.recommendations || [];
  const months = analytics?.month_on_month?.series || [];

  const handleAskSubmit = (e) => {
    e.preventDefault();
    if (!question.trim()) return;
    askMut.mutate(question.trim());
  };

  return (
    <div className="space-y-6">
      <ToastContainer toasts={toasts} />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="text-primary-600" size={24} />
            <h1 className="text-2xl font-bold text-gray-900">AI Sustainability Assistant</h1>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Analyzes your organization&apos;s verified historical data. Emission factors and statistics are strictly grounded in database records.
          </p>
        </div>
        <button
          onClick={() => analyzeMut.mutate()}
          disabled={analyzeMut.isPending}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors"
        >
          <RefreshCw size={16} className={analyzeMut.isPending ? 'animate-spin' : ''} />
          {analyzeMut.isPending ? 'Analyzing...' : 'Generate AI Recommendations'}
        </button>
      </div>

      {/* Guardrail Notice */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-start gap-3">
        <ShieldCheck className="text-emerald-700 mt-0.5 flex-shrink-0" size={18} />
        <p className="text-xs text-emerald-800">
          <strong>Verified Data Guardrails:</strong> All emission totals, month-on-month deltas, anomalies, and what-if calculations are computed by the backend using verified DB carbon factors. AI never invents emission factors, fabricates statistics, or guarantees savings.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-primary-50 text-primary-700 border border-primary-200'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon size={16} />
              {label}
              {id === 'recommendations' && recommendations.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-xs rounded-full bg-primary-600 text-white">
                  {recommendations.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: VERIFIED OVERVIEW */}
      {activeTab === 'overview' && analytics && (
        <div className="space-y-6">
          {/* Top KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border p-5">
              <p className="text-xs font-medium text-gray-500 uppercase">Total Verified CO₂e</p>
              <p className="text-2xl font-bold text-gray-900 mt-2">
                {analytics.totals.total_co2e_kg} <span className="text-xs font-normal text-gray-500">kg</span>
              </p>
              <p className="text-xs text-gray-400 mt-1">{analytics.data_coverage.total_records} historical records</p>
            </div>

            <div className="bg-white rounded-xl border p-5">
              <p className="text-xs font-medium text-gray-500 uppercase">Highest-Emission Category</p>
              <p className="text-xl font-bold text-gray-900 mt-2 capitalize">
                {analytics.highest_emission_category?.category || '—'}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {analytics.highest_emission_category
                  ? `${analytics.highest_emission_category.co2e_kg} kg (${analytics.highest_emission_category.share_pct}%)`
                  : 'No data'}
              </p>
            </div>

            <div className="bg-white rounded-xl border p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-gray-500 uppercase">Electricity & Renewable</p>
                <Zap size={16} className="text-amber-500" />
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-2">
                {analytics.electricity_analysis.renewable_share_pct}% <span className="text-xs font-normal text-gray-500">renewable</span>
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {analytics.electricity_analysis.total_kwh} kWh total ({analytics.electricity_analysis.total_co2e_kg} kg CO₂e)
              </p>
            </div>

            <div className="bg-white rounded-xl border p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-gray-500 uppercase">Fuel & Waste</p>
                <Fuel size={16} className="text-blue-500" />
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-2">
                {analytics.fuel_efficiency_analysis.total_fuel_and_transport_co2e_kg} <span className="text-xs font-normal text-gray-500">kg CO₂e</span>
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Waste diversion: {analytics.waste_analysis.diversion_rate_pct}%
              </p>
            </div>
          </div>

          {/* MoM Chart + Targets */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Month-on-Month Emissions</h3>
                  <p className="text-xs text-gray-500 capitalize">
                    Trend: {analytics.month_on_month.trend_direction.replace('_', ' ')}
                  </p>
                </div>
              </div>
              {months.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="total_co2e_kg" name="CO₂e (kg)" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-gray-400 py-12 text-center">No monthly history available yet.</p>
              )}
            </div>

            <div className="bg-white rounded-xl border p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Target size={18} className="text-primary-600" />
                <h3 className="text-sm font-semibold text-gray-900">Targets & Efficiency</h3>
              </div>
              <div className="space-y-3 text-sm">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500">Carbon Reduction Target</p>
                  <p className="font-semibold text-gray-900">
                    {analytics.targets_and_org.carbon_reduction_target || 'Not configured'}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500">Renewable Energy Target vs Actual</p>
                  <p className="font-semibold text-gray-900">
                    {analytics.targets_and_org.renewable_energy_target_pct ?? '—'}% target / {analytics.targets_and_org.current_renewable_share_pct}% actual
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500">Effective Fleet Mileage</p>
                  <p className="font-semibold text-gray-900">
                    {analytics.fuel_efficiency_analysis.mobile_transport.effective_km_per_liter ?? '—'} km/L
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500">Scope 1 / 2 / 3 (kg CO₂e)</p>
                  <p className="font-semibold text-gray-900">
                    {analytics.totals.by_scope.scope_1} / {analytics.totals.by_scope.scope_2} / {analytics.totals.by_scope.scope_3}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Unusual Consumption Detection */}
          <div className="bg-white rounded-xl border p-5">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle size={18} className="text-amber-500" />
              <h3 className="text-sm font-semibold text-gray-900">Unusual Consumption Detection</h3>
            </div>
            {analytics.unusual_consumption.length === 0 ? (
              <p className="text-sm text-gray-500">No statistical consumption anomalies detected across your historical logs.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-gray-500 uppercase bg-gray-50">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Recorded</th>
                      <th className="px-3 py-2">Category Mean</th>
                      <th className="px-3 py-2">Spike Ratio</th>
                      <th className="px-3 py-2">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {analytics.unusual_consumption.map((a) => (
                      <tr key={a.record_id}>
                        <td className="px-3 py-2 font-medium">{a.date}</td>
                        <td className="px-3 py-2 capitalize">{a.category}</td>
                        <td className="px-3 py-2">{a.co2e_kg} kg CO₂e</td>
                        <td className="px-3 py-2">{a.category_mean_co2e_kg} kg</td>
                        <td className="px-3 py-2 font-semibold text-amber-700">{a.ratio_to_mean}x (z={a.z_score})</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${a.severity === 'high' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                            {a.severity}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RECOMMENDATIONS & LIFECYCLE TRACKING */}
      {activeTab === 'recommendations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-xl border">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border rounded-lg px-3 py-1.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="new">New</option>
              <option value="accepted">Accepted</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
            </select>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="border rounded-lg px-3 py-1.5 text-sm"
            >
              <option value="">All Priorities</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
          </div>

          {loadingRecs ? (
            <LoadingSpinner />
          ) : recommendations.length === 0 ? (
            <div className="bg-white rounded-xl border p-10 text-center">
              <Sparkles className="mx-auto text-primary-400 mb-3" size={36} />
              <h3 className="text-base font-semibold text-gray-800">No recommendations generated yet</h3>
              <p className="text-sm text-gray-500 mt-1 mb-4">
                Click &quot;Generate AI Recommendations&quot; to analyze your verified historical emissions.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {recommendations.map((rec) => (
                <div key={rec.id} className="bg-white rounded-xl border p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 capitalize">
                        {(rec.category || 'general').replace(/_/g, ' ')}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${PRIORITY_STYLES[rec.priority] || PRIORITY_STYLES.medium}`}>
                        Priority: {rec.priority}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${DIFFICULTY_STYLES[rec.implementation_difficulty] || DIFFICULTY_STYLES.moderate}`}>
                        Difficulty: {rec.implementation_difficulty}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 capitalize">
                        Confidence: {rec.confidence_level}
                      </span>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${STATUS_STYLES[rec.status] || STATUS_STYLES.new}`}>
                      {STATUS_LABELS[rec.status] || rec.status}
                    </span>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p><strong className="text-gray-900">Finding:</strong> <span className="text-gray-700">{rec.finding}</span></p>
                    <p><strong className="text-gray-900">Evidence:</strong> <span className="text-gray-600">{rec.evidence}</span></p>
                    <div className="bg-primary-50 border border-primary-100 rounded-lg p-3">
                      <p className="text-primary-900"><strong>Recommendation:</strong> {rec.recommendation}</p>
                      <p className="text-xs text-primary-700 mt-1">
                        <strong>Expected Impact Range:</strong> {rec.expected_impact_range || 'Insufficient baseline data to quantify range'}
                      </p>
                    </div>
                    {Array.isArray(rec.assumptions) && rec.assumptions.length > 0 && (
                      <div className="text-xs text-gray-500">
                        <strong>Assumptions:</strong> {rec.assumptions.join(' • ')}
                      </div>
                    )}
                    <p className="text-xs text-gray-400">
                      Date Generated: {rec.date_generated ? new Date(rec.date_generated).toLocaleString() : '—'}
                    </p>
                  </div>

                  {/* Lifecycle Tracking Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                    <button
                      onClick={() => statusMut.mutate({ id: rec.id, status: 'accepted' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                    >
                      <CheckCircle2 size={14} /> Accept
                    </button>
                    <button
                      onClick={() => statusMut.mutate({ id: rec.id, status: 'in_progress' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100"
                    >
                      <PlayCircle size={14} /> In Progress
                    </button>
                    <button
                      onClick={() => statusMut.mutate({ id: rec.id, status: 'completed' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-green-50 text-green-700 hover:bg-green-100"
                    >
                      <Clock size={14} /> Completed
                    </button>
                    <button
                      onClick={() => statusMut.mutate({ id: rec.id, status: 'rejected' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-red-50 text-red-700 hover:bg-red-100"
                    >
                      <XCircle size={14} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MONTHLY REPORT EXPLAINER */}
      {activeTab === 'monthly' && (
        <div className="bg-white rounded-xl border p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="border rounded-lg px-3 py-2 text-sm"
            >
              <option value="">Latest Available Month</option>
              {months.map((m) => (
                <option key={m.month} value={m.month}>{m.month}</option>
              ))}
            </select>
            <button
              onClick={() => monthlyMut.mutate(selectedMonth)}
              disabled={monthlyMut.isPending}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg"
            >
              {monthlyMut.isPending ? 'Generating...' : 'Explain Monthly Report'}
            </button>
          </div>

          {monthlyResult && (
            <div className="space-y-4 pt-2">
              <h3 className="text-lg font-bold text-gray-900">{monthlyResult.explanation.title}</h3>
              <p className="text-sm text-gray-700 leading-relaxed">{monthlyResult.explanation.summary}</p>
              {monthlyResult.explanation.highlights?.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
                  {monthlyResult.explanation.highlights.map((h, i) => <li key={i}>{h}</li>)}
                </ul>
              )}
              <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-600 space-y-1">
                <p><strong>Evidence Used:</strong> {monthlyResult.explanation.evidence_used.join(' | ')}</p>
                <p><strong>Assumptions:</strong> {monthlyResult.explanation.assumptions.join(' | ')}</p>
                <p><strong>Confidence:</strong> {monthlyResult.explanation.confidence_level}</p>
                <p className="text-gray-400 italic">{monthlyResult.explanation.disclaimer}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: WHAT-IF SCENARIOS */}
      {activeTab === 'whatif' && (
        <div className="bg-white rounded-xl border p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Scenario Type</label>
              <select
                value={scenarioType}
                onChange={(e) => setScenarioType(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="solar_shift">Shift Grid Electricity to Solar</option>
                <option value="fuel_efficiency">Improve Fuel Efficiency</option>
                <option value="waste_diversion">Divert General Waste to Recycling</option>
                <option value="category_reduction">Reduce Specific Category</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Percentage ({scenarioPct}%)</label>
              <input
                type="range"
                min="5"
                max="100"
                step="5"
                value={scenarioPct}
                onChange={(e) => setScenarioPct(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
            {scenarioType === 'category_reduction' && (
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
                <select
                  value={scenarioCategory}
                  onChange={(e) => setScenarioCategory(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="electricity">Electricity</option>
                  <option value="transport">Transport</option>
                  <option value="fuel">Fuel</option>
                  <option value="waste">Waste</option>
                  <option value="food">Food</option>
                  <option value="water">Water</option>
                </select>
              </div>
            )}
          </div>

          <button
            onClick={() => whatIfMut.mutate({ scenario_type: scenarioType, percentage: scenarioPct, category: scenarioCategory })}
            disabled={whatIfMut.isPending}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg"
          >
            {whatIfMut.isPending ? 'Simulating...' : 'Simulate What-If Scenario'}
          </button>

          {whatIfResult && (
            <div className="space-y-4 pt-2 border-t">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500">Baseline Total</p>
                  <p className="text-lg font-bold text-gray-900">{whatIfResult.scenario.baseline_total_co2e_kg} kg CO₂e</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500">Projected Total</p>
                  <p className="text-lg font-bold text-primary-700">{whatIfResult.scenario.projected_total_co2e_kg} kg CO₂e</p>
                </div>
                <div className="bg-emerald-50 rounded-lg p-3">
                  <p className="text-xs text-emerald-700">Estimated Reduction</p>
                  <p className="text-lg font-bold text-emerald-800">
                    -{whatIfResult.scenario.estimated_reduction_kg} kg ({whatIfResult.scenario.estimated_reduction_pct}%)
                  </p>
                </div>
              </div>
              <p className="text-sm text-gray-700">{whatIfResult.explanation.summary}</p>
              <p className="text-xs text-gray-400 italic">{whatIfResult.explanation.disclaimer}</p>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: AI Q&A ASSISTANT */}
      {activeTab === 'qa' && (
        <div className="bg-white rounded-xl border p-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              'What is my highest emission category?',
              'How much of my electricity is renewable?',
              'Any unusual consumption spikes detected?',
              'How is my fuel efficiency?',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => askMut.mutate(preset)}
                className="text-xs px-3 py-1.5 rounded-full bg-gray-100 hover:bg-primary-50 hover:text-primary-700 text-gray-700 transition-colors"
              >
                {preset}
              </button>
            ))}
          </div>

          <form onSubmit={handleAskSubmit} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about your organization's verified carbon data..."
              className="flex-1 border rounded-lg px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={askMut.isPending || !question.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
            >
              <Send size={15} /> Ask
            </button>
          </form>

          <div className="space-y-3 pt-2">
            {qaHistory.map((item, idx) => (
              <div key={item.id || idx} className="border rounded-xl p-4 space-y-2 bg-gray-50">
                <p className="text-sm font-semibold text-gray-900">Q: {item.question}</p>
                <p className="text-sm text-gray-700">{item.answer}</p>
                {item.evidence_used?.length > 0 && (
                  <p className="text-xs text-gray-500"><strong>Evidence:</strong> {item.evidence_used.join(' • ')}</p>
                )}
                <p className="text-[11px] text-gray-400 italic">{item.disclaimer}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
