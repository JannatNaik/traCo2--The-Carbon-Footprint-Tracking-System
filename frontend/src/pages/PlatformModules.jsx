import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Layers, TrendingUp, ShieldCheck, CheckCircle2, Wallet, Plus } from 'lucide-react';
import client from '../api/client';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast, ToastContainer } from '../components/Toast';

export default function PlatformModules() {
  const qc = useQueryClient();
  const { toasts, addToast } = useToast();
  const [budgetInput, setBudgetInput] = useState('');
  const [offsetForm, setOffsetForm] = useState({ project_name: '', quantity_kg: '' });

  const { data: capsData, isLoading } = useQuery({
    queryKey: ['platform-capabilities'],
    queryFn: () => client.get('/api/platform/capabilities').then((r) => r.data),
  });
  const { data: budget } = useQuery({
    queryKey: ['platform-budget'],
    queryFn: () => client.get('/api/platform/carbon-budget').then((r) => r.data),
  });
  const { data: forecast } = useQuery({
    queryKey: ['platform-forecast'],
    queryFn: () => client.get('/api/platform/forecast').then((r) => r.data),
  });
  const { data: quality } = useQuery({
    queryKey: ['platform-quality'],
    queryFn: () => client.get('/api/platform/data-quality').then((r) => r.data),
  });
  const { data: esg } = useQuery({
    queryKey: ['platform-esg'],
    queryFn: () => client.get('/api/platform/esg-readiness').then((r) => r.data),
  });
  const { data: offsetsData } = useQuery({
    queryKey: ['platform-offsets'],
    queryFn: () => client.get('/api/platform/offsets').then((r) => r.data),
  });

  const budgetMut = useMutation({
    mutationFn: (monthly_budget_kg) => client.put('/api/platform/carbon-budget', { monthly_budget_kg }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-budget'] });
      addToast('Carbon budget updated', 'success');
      setBudgetInput('');
    },
  });

  const offsetMut = useMutation({
    mutationFn: (payload) => client.post('/api/platform/offsets', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-offsets'] });
      addToast('Carbon offset recorded', 'success');
      setOffsetForm({ project_name: '', quantity_kg: '' });
    },
  });

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <ToastContainer toasts={toasts} />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Layers className="text-primary-600" size={24} /> ESG &amp; Future Capabilities Hub
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Extensible platform modules: Carbon Budget, Forecasting, Data Quality, ESG Readiness, Offsets, and Capability Registry.
        </p>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-xl border p-5 space-y-3">
          <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2"><Wallet size={16} className="text-primary-600" /> Carbon Budget (30d)</h2>
          <p className="text-2xl font-bold text-gray-900">{budget?.spent_30d_kg ?? 0} / {budget?.monthly_budget_kg ?? 0} kg</p>
          <p className="text-xs text-gray-500">Remaining: {budget?.remaining_30d_kg ?? 0} kg ({budget?.utilization_pct ?? 0}%)</p>
          <div className="flex gap-2">
            <input type="number" placeholder="Monthly kg" value={budgetInput} onChange={(e) => setBudgetInput(e.target.value)} className="border rounded-lg px-2.5 py-1 text-xs flex-1" />
            <button onClick={() => budgetInput && budgetMut.mutate(Number(budgetInput))} className="px-3 py-1 bg-primary-600 text-white text-xs font-semibold rounded-lg">Set</button>
          </div>
        </div>

        <div className="bg-white rounded-xl border p-5 space-y-3">
          <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2"><TrendingUp size={16} className="text-blue-600" /> Carbon Forecasting (3-Mo)</h2>
          {forecast?.supported ? (
            <div className="space-y-1 text-xs">
              {forecast.forecast_months.map((m) => (
                <div key={m.month} className="flex justify-between bg-gray-50 px-2.5 py-1.5 rounded">
                  <span>{m.month}</span>
                  <span className="font-semibold">{m.projected_co2e_kg} kg CO₂e</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400">{forecast?.reason || 'Insufficient data'}</p>
          )}
        </div>

        <div className="bg-white rounded-xl border p-5 space-y-2">
          <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2"><ShieldCheck size={16} className="text-emerald-600" /> Data Quality &amp; ESG Readiness</h2>
          <p className="text-sm">Data Quality Score: <strong>{quality?.score ?? 0}/100</strong></p>
          <p className="text-sm">ESG Readiness: <strong>{esg?.readiness_pct ?? 0}%</strong></p>
          <div className="space-y-1 pt-1">
            {(esg?.checklist || []).slice(0, 4).map((c) => (
              <p key={c.item} className="text-[11px] flex items-center gap-1.5 text-gray-600">
                <CheckCircle2 size={12} className={c.complete ? 'text-green-600' : 'text-gray-300'} /> {c.item}
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Carbon Offsets */}
      <div className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="text-sm font-semibold text-gray-900">Carbon Offset Records</h2>
        <div className="flex flex-wrap gap-2">
          <input placeholder="Offset project name" value={offsetForm.project_name} onChange={(e) => setOffsetForm({ ...offsetForm, project_name: e.target.value })} className="border rounded-lg px-3 py-1.5 text-xs flex-1" />
          <input type="number" placeholder="Quantity (kg CO₂e)" value={offsetForm.quantity_kg} onChange={(e) => setOffsetForm({ ...offsetForm, quantity_kg: e.target.value })} className="border rounded-lg px-3 py-1.5 text-xs w-40" />
          <button onClick={() => offsetMut.mutate(offsetForm)} className="px-3 py-1.5 bg-primary-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1">
            <Plus size={13} /> Record Offset
          </button>
        </div>
        {(offsetsData?.offsets || []).map((o) => (
          <div key={o.id} className="text-xs bg-gray-50 p-2.5 rounded-lg flex justify-between">
            <span><strong>{o.project_name}</strong> ({o.registry})</span>
            <span className="font-semibold text-emerald-700">{o.quantity_kg} kg CO₂e</span>
          </div>
        ))}
      </div>

      {/* 14-Capability Extensible Architecture Registry */}
      <div className="bg-white rounded-xl border p-5">
        <h2 className="text-sm font-semibold text-gray-900 mb-3">Platform Architecture Registry (14 Capabilities)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(capsData?.capabilities || []).map((c) => (
            <div key={c.key} className="bg-gray-50 rounded-lg p-3 border border-gray-100 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-gray-900">{c.name}</p>
                <p className="text-[10px] text-gray-400 font-mono">{c.endpoint}</p>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">{c.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
