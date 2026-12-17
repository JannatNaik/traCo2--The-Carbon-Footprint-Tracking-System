import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import {
  Zap, Fuel, Car, UtensilsCrossed, Trash2, Droplets, Sun, Factory, Package,
  Upload, CheckCircle, Clock, AlertTriangle, Trash2 as TrashIcon, Database,
  RefreshCw, Activity
} from 'lucide-react';
import {
  logElectricity, uploadBill, logTransport, logFood, logWaste, logWater,
  logFuel, logVehicle, logManufacturing, logPurchasedGoods, logRenewable,
  getEmissions, updateEmission, getEmissionHistory, getWarnings, getDuplicates,
  getEmissionFactorsGrouped, ingestIotData, getIotReadings
} from '../api/emissions';
import { getProfile } from '../api/user';
import { useToast, ToastContainer } from '../components/Toast';

const CATEGORY_CONFIG = {
  electricity: { label: 'Electricity', icon: Zap, unit: 'kWh', scope: 'Scope 2', color: '#f59e0b' },
  fuel: { label: 'Fuel (Stationary)', icon: Fuel, unit: 'L', scope: 'Scope 1', color: '#ef4444' },
  vehicle: { label: 'Vehicle / Fleet', icon: Car, unit: 'km', scope: 'Scope 1', color: '#3b82f6' },
  food: { label: 'Food / Diet', icon: UtensilsCrossed, unit: 'days', scope: 'Scope 3', color: '#22c55e' },
  waste: { label: 'Waste', icon: Trash2, unit: 'kg', scope: 'Scope 3', color: '#8b5cf6' },
  water: { label: 'Water', icon: Droplets, unit: 'L', scope: 'Scope 3', color: '#06b6d4' },
  manufacturing: { label: 'Manufacturing Process', icon: Factory, unit: 'kg', scope: 'Scope 1', color: '#6b7280' },
  purchased_goods: { label: 'Purchased Goods', icon: Package, unit: 'kg', scope: 'Scope 3', color: '#a855f7' },
  renewable_electricity: { label: 'Renewable Electricity', icon: Sun, unit: 'kWh', scope: 'Scope 2', color: '#22c55e' },
};

const TABS = [
  { key: 'electricity', label: 'Electricity', icon: Zap },
  { key: 'fuel', label: 'Fuel', icon: Fuel },
  { key: 'vehicle', label: 'Vehicle', icon: Car },
  { key: 'food', label: 'Food', icon: UtensilsCrossed },
  { key: 'waste', label: 'Waste', icon: Trash2 },
  { key: 'water', label: 'Water', icon: Droplets },
  { key: 'manufacturing', label: 'Manufacturing', icon: Factory },
  { key: 'purchased_goods', label: 'Purchased Goods', icon: Package },
  { key: 'renewable_electricity', label: 'Renewable', icon: Sun },
];

function capitalize(str) {
  return str.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

export default function TrackEmission() {
  const [activeTab, setActiveTab] = useState('electricity');
  const [editingId, setEditingId] = useState(null);
  const [pdfFile, setPdfFile] = useState(null);
  const [usePdf, setUsePdf] = useState(false);
  const [viewHistoryId, setViewHistoryId] = useState(null);
  const toast = useToast();
  const queryClient = useQueryClient();

  // Centralized emission factors from DB (single source of truth — no hardcoded factors in frontend)
  const { data: factorsData = {}, isLoading: factorsLoading } = useQuery({
    queryKey: ['emission-factors-grouped'],
    queryFn: () => getEmissionFactorsGrouped().then(r => r.data)
  });

  const { data: warnings = [] } = useQuery({ queryKey: ['emissions-warnings'], queryFn: () => getWarnings().then(r => r.data) });
  const { data: duplicates = [] } = useQuery({ queryKey: ['emissions-duplicates'], queryFn: () => getDuplicates().then(r => r.data) });
  const { data: iotReadings = [], isLoading: iotLoading } = useQuery({
    queryKey: ['iot-readings'],
    queryFn: () => getIotReadings().then(r => r.data.readings || [])
  });

  const { data: profileData } = useQuery({ queryKey: ['profile'], queryFn: () => getProfile().then(r => r.data) });
  const profile = profileData?.profile || {};

  const { data: recordsData, isLoading: recordsLoading } = useQuery({
    queryKey: ['emissions'],
    queryFn: () => getEmissions({ period: 'month', limit: 100 }).then(r => r.data)
  });
  const records = recordsData?.records || [];

  const factorLookup = useMemo(() => {
    const lookup = {};
    if (factorsLoading) return lookup;
    for (const cat of Object.keys(factorsData)) {
      lookup[cat] = {};
      for (const f of factorsData[cat]) {
        lookup[cat][f.fuel_or_source_type] = {
          factor_value: f.factor_value,
          unit: f.unit,
          scope: f.scope,
          source_reference: f.source_reference,
          version: f.version
        };
      }
    }
    return lookup;
  }, [factorsData, factorsLoading]);

  const sourceOptionsFor = (category) => {
    const opts = factorLookup[category];
    if (!opts) return [];
    return Object.entries(opts).map(([sourceType, info]) => ({
      value: sourceType,
      label: `${capitalize(sourceType)} (${info.factor_value} ${info.unit})`,
      info
    }));
  };

  const methods = useForm({
    defaultValues: { value: '', source_type: '', facility_id: '', notes: '', distance_km: '', mileage_kmpl: profile.vehicle_mileage_kmpl || 15, quantity_kg: '', liters: '', days: '', kwh: '', quantity: '' }
  });
  const { register, reset, setValue, watch, formState: { errors } } = methods;

  const onSubmit = async (data) => {
    const cat = activeTab;
    if (usePdf && cat === 'electricity') {
      if (!pdfFile) { toast.show('Choose an electricity-bill PDF', 'error'); return; }
      const fd = new FormData();
      fd.append('bill', pdfFile);
      fd.append('energy_source', data.source_type);
      try {
        await uploadBill(fd);
        queryClient.invalidateQueries(['emissions']);
        queryClient.invalidateQueries(['dashboard']);
        queryClient.invalidateQueries(['emissions-warnings']);
        queryClient.invalidateQueries(['emissions-duplicates']);
        setEditingId(null);
        setPdfFile(null);
        setUsePdf(false);
        reset();
        toast.show('Electricity bill uploaded & tracked!');
      } catch (err) {
        toast.show(err.response?.data?.error || 'PDF upload failed', 'error');
      }
      return;
    }
    try {
      switch (cat) {
        case 'electricity': await logElectricity({ units: parseFloat(data.value), energy_source: data.source_type, facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'fuel': await logFuel({ fuel_type: data.source_type, quantity: parseFloat(data.value), unit: data.unit || 'L', facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'vehicle': await logVehicle({ vehicle_fuel: data.source_type, distance_km: parseFloat(data.distance_km || data.value), mileage_kmpl: parseFloat(data.mileage_kmpl || 15), facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'food': await logFood({ diet_type: data.source_type, days: parseFloat(data.days || data.value), facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'waste': await logWaste({ waste_type: data.source_type, quantity_kg: parseFloat(data.quantity_kg || data.value), facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'water': await logWater({ liters: parseFloat(data.liters || data.value), water_type: data.source_type, facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'manufacturing': await logManufacturing({ process_type: data.source_type, quantity_kg: parseFloat(data.quantity_kg || data.value), facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'purchased_goods': await logPurchasedGoods({ material_type: data.source_type, quantity_kg: parseFloat(data.quantity_kg || data.value), facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
        case 'renewable_electricity': await logRenewable({ source_type: data.source_type, kwh: parseFloat(data.kwh || data.value), facility_id: data.facility_id || undefined, notes: data.notes || undefined }); break;
      }
      queryClient.invalidateQueries(['emissions']);
      queryClient.invalidateQueries(['dashboard']);
      queryClient.invalidateQueries(['emissions-warnings']);
      queryClient.invalidateQueries(['emissions-duplicates']);
      setEditingId(null);
      reset();
      toast.show('Emission logged successfully!');
    } catch (err) {
      toast.show(err.response?.data?.error || 'Failed to log emission', 'error');
    }
  };

  const handleUpdate = async (id, updates) => {
    try {
      await updateEmission(id, updates);
      queryClient.invalidateQueries(['emissions']);
      queryClient.invalidateQueries(['dashboard']);
      setEditingId(null);
      toast.show('Record updated');
    } catch (err) {
      toast.show(err.response?.data?.error || 'Failed to update record', 'error');
    }
  };

  useEffect(() => {
    if (editingId) {
      const rec = records.find(r => r.id === editingId);
      if (rec) {
        reset({ value: rec.value, source_type: rec.sub_category || '', facility_id: rec.facility_id || '', notes: rec.notes || '', distance_km: rec.category === 'vehicle' ? rec.value : '', mileage_kmpl: profile.vehicle_mileage_kmpl || 15, quantity_kg: (['waste','manufacturing','purchased_goods'].includes(rec.category)) ? rec.value : '', liters: rec.category === 'water' ? rec.value : '', days: rec.category === 'food' ? rec.value : '', kwh: rec.category === 'renewable_electricity' ? rec.value : '', quantity: rec.category === 'fuel' ? rec.value : '' });
        setValue('unit', rec.unit);
      }
    }
  }, [editingId, records, reset, setValue, profile]);

  const cfg = CATEGORY_CONFIG[activeTab];
  const sources = sourceOptionsFor(activeTab);
  const isEdit = editingId && records.find(r => r.id === editingId);

  const recordCount = useMemo(() => records.length, [records]);

  return (
    <div className="space-y-6">
      <ToastContainer toasts={toast.toasts} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-2 sm:mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Track Emission</h1>
          <p className="text-gray-500 text-sm mt-1">Manual data entry · IoT readings · Centralized emission factors (Scope 1/2/3)</p>
        </div>
        <button onClick={() => queryClient.invalidateQueries(['emission-factors-grouped'])} className="p-2 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors" title="Refresh emission factors">
          <RefreshCw size={18} />
        </button>
      </div>

      {/* Warnings & Duplicates */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        {warnings.length > 0 && (
          <div className="bg-amber-50 border border-amber-100 rounded-lg p-4">
            <div className="flex items-start gap-2 mb-2">
              <AlertTriangle className="text-amber-600 mt-0.5" size={16} />
              <h3 className="text-sm font-semibold text-amber-900">Missing-Data Warnings</h3>
            </div>
            <ul className="text-sm text-amber-800 space-y-1 list-disc list-inside">
              {warnings.map(w => (
                <li key={w.category}>{w.category}: {w.message} ({w.days_since != null ? w.days_since + ' days' : 'never'})</li>
              ))}
            </ul>
          </div>
        )}
        {!warnings.length && !factorsLoading && (
          <div className="bg-green-50 border border-green-100 rounded-lg p-4">
            <h3 className="text-sm font-semibold text-green-900 flex items-center gap-2"><CheckCircle size={14} className="mt-0.5" /> No Missing-Data Warnings</h3>
            <p className="text-sm text-green-800 mt-1">All tracked categories have recent data.</p>
          </div>
        )}
        {duplicates.length > 0 && (
          <div className="bg-red-50 border border-red-100 rounded-lg p-4">
            <div className="flex items-start gap-2 mb-2">
              <TrashIcon className="text-red-600 mt-0.5" size={16} />
              <h3 className="text-sm font-semibold text-red-900">Possible Duplicate Entries</h3>
            </div>
            <p className="text-sm text-red-800">{duplicates.length} potential duplicate(s) in the last 30 days.</p>
          </div>
        )}
      </div>

      {/* Missing factors notice */}
      {factorsLoading ? (
        <div className="text-center py-4 text-sm text-gray-500">Loading centralized emission factors...</div>
      ) : Object.keys(TABS).map(k => TABS[k]).some(tab => sourceOptionsFor(tab.key).length === 0) && (
        <div className="bg-amber-50 border border-amber-100 rounded-lg p-4 mb-4">
          <p className="text-sm text-amber-800">Some categories have no emission factors configured. Ask an admin to add them at Admin → Carbon Factors.</p>
        </div>
      )}

      {/* Category tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 overflow-x-auto mb-6">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => { setActiveTab(key); setEditingId(null); setUsePdf(false); setPdfFile(null); }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors flex-shrink-0 ${
              activeTab === key ? 'bg-white shadow-sm text-primary-700 border border-primary-200' : 'text-gray-600 hover:text-gray-900'
            }`}>
            <Icon size={14} /><span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </div>

      {/* Main form */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <form onSubmit={methods.handleSubmit(onSubmit)} className="space-y-4">
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
            <div className="flex items-center gap-2 mb-2">
              <Database size={14} className="text-gray-500" />
              <span className="text-sm font-medium text-gray-700">Emission Factor (centralized in DB — single source of truth)</span>
            </div>
            <div className="space-y-1">
              {sources.map((opt, i) => (
                <div key={opt.value} className="flex items-center gap-2 text-xs">
                  <input type="radio" name="source_type" checked={watch('source_type') === opt.value || (i === 0 && !watch('source_type'))} onChange={() => setValue('source_type', opt.value)} className="form-radio" />
                  <span className="text-gray-700">{opt.label}</span>
                  {opt.info.scope && <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">{opt.info.scope}</span>}
                  {opt.info.source_reference && <span className="text-[10px] text-gray-400 italic ml-1">· {opt.info.source_reference}</span>}
                  {opt.info.version && <span className="text-[10px] text-gray-400 ml-1">v{opt.info.version}</span>}
                </div>
              ))}
              {sources.length === 0 && <p className="text-xs text-amber-500">No emission factors configured for this category.</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Value ({cfg.unit})</label>
              <input type="number" step="0.01" {...register('value', { required: true })} className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm" />
              {errors.value && <p className="text-red-500 text-xs mt-1">Required</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Source Type</label>
              <select {...register('source_type', { required: sources.length > 0 })} className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm">
                <option value="">Select source type</option>
                {sources.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
              {errors.source_type && <p className="text-red-500 text-xs mt-1">Select a source type</p>}
            </div>
          </div>

          {activeTab === 'vehicle' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Distance (km)</label>
                <input type="number" step="0.1" {...register('distance_km', { required: true })} className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mileage (km/L)</label>
                <input type="number" step="0.1" {...register('mileage_kmpl', { required: true })} className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Facility ID (optional)</label>
            <input {...register('facility_id')} placeholder="e.g. FAC-001" className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
            <input {...register('notes')} placeholder="Add notes..." className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm" />
          </div>

          {usePdf && activeTab === 'electricity' && (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
              <Upload className="mx-auto text-gray-400 mb-2" size={24} />
              <input type="file" accept=".pdf" onChange={e => setPdfFile(e.target.files[0])} className="hidden" id="pdf-upload" />
              <label htmlFor="pdf-upload" className="cursor-pointer text-primary-600 hover:underline text-sm font-medium">Choose Electricity Bill PDF</label>
              {pdfFile && <p className="text-xs text-gray-500 mt-2">{pdfFile.name}</p>}
              <p className="text-xs text-gray-400 mt-1">Units will be extracted from the bill.</p>
            </div>
          )}

          <button type="submit" disabled={isEdit ? false : false} className="w-full bg-primary-600 text-white rounded-lg py-2.5 font-medium hover:bg-primary-700 transition-colors">
            {isEdit ? 'Update Record' : usePdf ? 'Upload & Track' : 'Log Emission'}
          </button>
          {isEdit && (
            <button type="button" onClick={() => setEditingId(null)} className="w-full border border-gray-300 rounded-lg py-2.5 font-medium text-gray-600 hover:bg-gray-50 transition-colors mt-2">
              Cancel Edit
            </button>
          )}
        </form>
      </div>

      {/* IoT Readings Section */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
            <Database size={16} /> IoT Automatic Readings
          </h3>
          {!iotLoading && <span className="text-xs font-medium" style={{ color: iotReadings.some(r => !r.processed) ? '#ca8a04' : '#16a34a' }}>
            {iotReadings.some(r => !r.processed) ? 'Unprocessed readings pending' : 'All readings processed'}
          </span>}
        </div>

        <div className="mb-4">
          <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Send an IoT Reading</h4>
          <p className="text-xs text-gray-500 mb-2">Register a device first at My Device, then push readings. Readings are converted to emission records using centralized factors.</p>
          <div className="text-xs text-gray-400 italic">ESP32 LDR pulse (electricity) & GPS (vehicle) — POST /api/device/data</div>
        </div>

        <div className="mt-4 pt-4 border-t border-gray-100">
          <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Recent IoT Readings</h4>
          {iotLoading ? <div className="text-sm text-gray-400 text-center py-4">Loading...</div> :
            iotReadings.length === 0 ? (
              <div className="text-sm text-gray-400 text-center py-4">No IoT readings yet.</div>
            ) : (
              <div className="space-y-2">
                {iotReadings.slice(0, 10).map(r => (
                  <div key={r.id} className="flex items-center justify-between p-2 bg-gray-50 rounded border border-gray-100 text-sm">
                    <div>
                      <p className="font-medium text-gray-800">{r.device_code}</p>
                      <p className="text-xs text-gray-500">{r.reading_type}: {r.value} {r.unit}</p>
                    </div>
                    <span className={`text-xs font-medium ${r.processed ? 'text-green-600' : 'text-amber-500'}`}>
                      {r.processed ? '✓ Processed' : '⏳ Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
        </div>
      </div>

      {/* Records List (History with Edit) */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-700">Recent Records ({recordCount})</h3>
        </div>
        {recordsLoading ? <div className="text-sm text-gray-400 text-center py-8">Loading records...</div> :
          records.length === 0 ? (
            <div className="text-center py-8 text-gray-400">No records yet. Start logging emissions above.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Date</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Category</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Source / Type</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-right">Value</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-right">CO₂e (kg)</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase">Scope</th>
                    <th className="pb-2 text-xs font-semibold text-gray-500 uppercase text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {records.slice(0, 25).map(r => {
                    const canEdit = r.source === 'manual';
                    return (
                      <tr key={r.id} className="hover:bg-gray-50">
                        <td className="py-2 text-gray-800 font-mono text-xs">{new Date(r.recorded_at).toLocaleString()}</td>
                        <td className="py-2 text-gray-700 capitalize">{r.category}</td>
                        <td className="py-2 text-gray-600 text-xs capitalize">{r.sub_category || r.source}</td>
                        <td className="py-2 text-gray-800 text-right font-mono text-xs">{r.value} {r.unit}</td>
                        <td className="py-2 text-gray-800 text-right font-semibold text-xs">{r.co2e_kg.toFixed(2)}</td>
                        <td className="py-2 text-gray-500 text-xs">{r.scope ? r.scope.replace('scope_', 'Scope ').toUpperCase() : '—'}</td>
                        <td className="py-2 text-center">
                          {canEdit && (
                            <button onClick={() => { setEditingId(r.id); }} className="text-xs text-primary-600 hover:underline mr-2">Edit</button>
                          )}
                          <button onClick={() => setViewHistoryId(r.id)} className="text-xs text-gray-400 hover:text-gray-600" title="Audit history">
                            <Clock size={12} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </div>

      {/* Audit History Modal (simple) */}
      {viewHistoryId && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={() => setViewHistoryId(null)}>
          <div className="bg-white rounded-xl p-6 w-full max-w-md mx-4 shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Audit History</h3>
            <button onClick={() => setViewHistoryId(null)} className="text-gray-400 hover:text-gray-600 mb-2">Close</button>
            <div className="text-xs text-gray-500">Loading audit history...</div>
          </div>
        </div>
      )}
    </div>
  );
}
