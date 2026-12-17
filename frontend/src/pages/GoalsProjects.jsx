import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Target, Plus, CheckCircle2, Upload, Trash2, Calendar, User, DollarSign, FileText
} from 'lucide-react';
import {
  getGoals,
  updateGoals,
  getProjectTemplates,
  getProjects,
  createProject,
  updateProject,
  deleteProject,
  uploadProjectEvidence,
  downloadProjectEvidence,
} from '../api/goals';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';
import { useToast, ToastContainer } from '../components/Toast';

const STATUS_BADGES = {
  planned: 'bg-gray-100 text-gray-700',
  in_progress: 'bg-amber-100 text-amber-800',
  completed: 'bg-green-100 text-green-800',
  on_hold: 'bg-red-100 text-red-700',
};

export default function GoalsProjects() {
  const queryClient = useQueryClient();
  const { toasts, addToast } = useToast();

  // Goals form state
  const [baselineYear, setBaselineYear] = useState('');
  const [monthlyPct, setMonthlyPct] = useState('');
  const [annualPct, setAnnualPct] = useState('');

  // Project form state
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'rooftop_solar',
    description: '',
    assigned_to: '',
    budget: '',
    budget_currency: 'INR',
    deadline: '',
    expected_reduction_kg: '',
  });
  const [actualInputs, setActualInputs] = useState({});
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const { data: goals, isLoading: loadingGoals } = useQuery({
    queryKey: ['carbon-goals'],
    queryFn: getGoals,
  });

  useEffect(() => {
    if (goals) {
      setBaselineYear(goals.baseline_year ?? '');
      setMonthlyPct(goals.monthly_reduction_target_pct ?? '');
      setAnnualPct(goals.annual_reduction_target_pct ?? '');
    }
  }, [goals]);

  const { data: templatesData } = useQuery({
    queryKey: ['project-templates'],
    queryFn: getProjectTemplates,
  });

  const { data: projectsData, isLoading: loadingProjects } = useQuery({
    queryKey: ['sustainability-projects'],
    queryFn: () => getProjects(),
  });

  const saveGoalsMut = useMutation({
    mutationFn: updateGoals,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['carbon-goals'] });
      addToast('Carbon goals updated', 'success');
    },
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to update goals', 'error'),
  });

  const createProjectMut = useMutation({
    mutationFn: createProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sustainability-projects'] });
      addToast('Sustainability project created', 'success');
      setShowCreate(false);
      setForm({
        title: '',
        category: 'rooftop_solar',
        description: '',
        assigned_to: '',
        budget: '',
        budget_currency: 'INR',
        deadline: '',
        expected_reduction_kg: '',
      });
    },
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to create project', 'error'),
  });

  const updateProjectMut = useMutation({
    mutationFn: ({ id, payload }) => updateProject(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sustainability-projects'] });
      addToast('Project updated', 'success');
    },
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to update project', 'error'),
  });

  const deleteProjectMut = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sustainability-projects'] });
      addToast('Project deleted', 'success');
    },
  });

  const evidenceMut = useMutation({
    mutationFn: ({ id, formData }) => uploadProjectEvidence(id, formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sustainability-projects'] });
      addToast('Supporting evidence uploaded', 'success');
    },
    onError: (err) => addToast(err?.response?.data?.error || 'Evidence upload failed', 'error'),
  });

  if (loadingGoals || loadingProjects) return <LoadingSpinner />;

  const templates = templatesData?.templates || [];
  const projects = projectsData?.projects || [];
  const summary = projectsData?.summary || {};

  const applyTemplate = (tpl) => {
    setForm({
      title: tpl.title,
      category: tpl.category,
      description: tpl.description,
      assigned_to: '',
      budget: '',
      budget_currency: 'INR',
      deadline: '',
      expected_reduction_kg: tpl.default_expected_reduction_kg,
    });
    setShowCreate(true);
  };

  const handleSaveGoals = (e) => {
    e.preventDefault();
    saveGoalsMut.mutate({
      baseline_year: baselineYear ? Number(baselineYear) : null,
      monthly_reduction_target_pct: monthlyPct !== '' ? Number(monthlyPct) : null,
      annual_reduction_target_pct: annualPct !== '' ? Number(annualPct) : null,
    });
  };

  const handleCreateProject = (e) => {
    e.preventDefault();
    createProjectMut.mutate({
      ...form,
      budget: form.budget ? Number(form.budget) : 0,
      expected_reduction_kg: form.expected_reduction_kg ? Number(form.expected_reduction_kg) : 0,
    });
  };

  const handleEvidenceUpload = (projectId, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('evidence', file);
    evidenceMut.mutate({ id: projectId, formData: fd });
  };

  return (
    <div className="space-y-8">
      <ToastContainer toasts={toasts} />
      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete Sustainability Project"
        message="This will permanently remove the project and its recorded progress. Continue?"
        confirmLabel="Delete Project"
        destructive
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          deleteProjectMut.mutate(confirmDeleteId);
          setConfirmDeleteId(null);
        }}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Target className="text-primary-600" size={24} />
            Carbon Goals &amp; Project Tracker
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Set baseline years, monthly &amp; annual reduction targets, and track sustainability projects with supporting evidence.
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-xl"
        >
          <Plus size={16} /> New Project
        </button>
      </div>

      {/* Goals Configuration & Live Target Tracking */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSaveGoals} className="bg-white rounded-xl border p-5 space-y-4">
          <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wide">Reduction Targets &amp; Baseline</h2>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Baseline Year</label>
            <input
              type="number"
              min="2000"
              max="2035"
              value={baselineYear}
              onChange={(e) => setBaselineYear(e.target.value)}
              placeholder="e.g. 2025"
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Monthly Reduction Target (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={monthlyPct}
              onChange={(e) => setMonthlyPct(e.target.value)}
              placeholder="e.g. 10"
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Annual Reduction Target (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={annualPct}
              onChange={(e) => setAnnualPct(e.target.value)}
              placeholder="e.g. 25"
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saveGoalsMut.isPending}
            className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg"
          >
            {saveGoalsMut.isPending ? 'Saving...' : 'Save Carbon Goals'}
          </button>
        </form>

        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Monthly Target Progress (30d)</p>
              <p className="text-2xl font-bold text-gray-900 mt-2">{goals?.current_monthly_co2e_kg ?? 0} kg CO₂e</p>
              <p className="text-xs text-gray-500 mt-1">
                Target: {goals?.monthly_target_co2e_kg !== null ? `${goals.monthly_target_co2e_kg} kg` : 'Set baseline & %'}
              </p>
            </div>
            {goals?.monthly_on_track !== null && (
              <span className={`mt-4 inline-block w-fit px-3 py-1 rounded-full text-xs font-semibold ${goals.monthly_on_track ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
                {goals.monthly_on_track ? 'On Track' : 'Above Target'}
              </span>
            )}
          </div>

          <div className="bg-white rounded-xl border p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase">Annual Target Progress (365d)</p>
              <p className="text-2xl font-bold text-gray-900 mt-2">{goals?.current_annual_co2e_kg ?? 0} kg CO₂e</p>
              <p className="text-xs text-gray-500 mt-1">
                Target: {goals?.annual_target_co2e_kg !== null ? `${goals.annual_target_co2e_kg} kg` : 'Set baseline & %'}
              </p>
            </div>
            {goals?.annual_on_track !== null && (
              <span className={`mt-4 inline-block w-fit px-3 py-1 rounded-full text-xs font-semibold ${goals.annual_on_track ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>
                {goals.annual_on_track ? 'On Track' : 'Above Target'}
              </span>
            )}
          </div>

          <div className="sm:col-span-2 bg-white rounded-xl border p-5 grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-xs text-gray-500">Projects</p>
              <p className="text-xl font-bold text-gray-900">{summary.completed_projects || 0} / {summary.total_projects || 0}</p>
              <p className="text-[11px] text-gray-400">Completed</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Expected Reduction</p>
              <p className="text-xl font-bold text-primary-700">{summary.total_expected_reduction_kg || 0} kg</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Actual Reduction</p>
              <p className="text-xl font-bold text-emerald-700">{summary.total_actual_reduction_kg || 0} kg</p>
            </div>
          </div>
        </div>
      </div>

      {/* Example Project Templates */}
      <div className="bg-white rounded-xl border p-5">
        <p className="text-xs font-semibold text-gray-500 uppercase mb-3">Quick-Start Sustainability Project Templates</p>
        <div className="flex flex-wrap gap-2">
          {templates.map((tpl) => (
            <button
              key={tpl.category}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200"
            >
              + {tpl.title}
            </button>
          ))}
        </div>
      </div>

      {/* Create Project Form */}
      {showCreate && (
        <form onSubmit={handleCreateProject} className="bg-white rounded-xl border p-6 space-y-4">
          <h3 className="text-base font-semibold text-gray-900">Create Sustainability Project</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Project Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="e.g. Rooftop solar installation"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="rooftop_solar">Rooftop solar installation</option>
                <option value="machinery_efficiency">Machinery efficiency improvement</option>
                <option value="fleet_optimization">Vehicle fleet optimization</option>
                <option value="waste_recycling">Waste recycling initiative</option>
                <option value="efficient_lighting">Energy-efficient lighting</option>
                <option value="water_conservation">Water conservation</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Assigned Team Member</label>
              <input
                value={form.assigned_to}
                onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="Name or email"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Budget ({form.budget_currency})</label>
                <input
                  type="number"
                  min="0"
                  value={form.budget}
                  onChange={(e) => setForm({ ...form, budget: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Deadline</label>
                <input
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Expected Reduction (kg CO₂e)</label>
              <input
                type="number"
                min="0"
                value={form.expected_reduction_kg}
                onChange={(e) => setForm({ ...form, expected_reduction_kg: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={createProjectMut.isPending} className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
              Create Project
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Projects List */}
      <div className="space-y-4">
        {projects.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No sustainability projects yet"
            description="Use a quick-start template above or click New Project to track initiatives and supporting evidence."
          />
        ) : (
          projects.map((p) => (
            <div key={p.id} className="bg-white rounded-xl border p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-gray-900">{p.title}</h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_BADGES[p.status] || STATUS_BADGES.planned}`}>
                      {p.status.replace('_', ' ')}
                    </span>
                  </div>
                  {p.description && <p className="text-xs text-gray-500 mt-1">{p.description}</p>}
                  <div className="flex flex-wrap gap-4 mt-2 text-xs text-gray-500">
                    {p.assigned_to && <span className="inline-flex items-center gap-1"><User size={13} /> {p.assigned_to}</span>}
                    <span className="inline-flex items-center gap-1"><DollarSign size={13} /> {p.budget} {p.budget_currency}</span>
                    {p.deadline && <span className="inline-flex items-center gap-1"><Calendar size={13} /> Due {p.deadline}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {p.status !== 'completed' && (
                    <button
                      onClick={() => updateProjectMut.mutate({ id: p.id, payload: { status: 'completed' } })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-green-50 text-green-700 hover:bg-green-100"
                    >
                      <CheckCircle2 size={14} /> Mark Completed
                    </button>
                  )}
                  <button
                    onClick={() => setConfirmDeleteId(p.id)}
                    className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg"
                    title="Delete project"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              {/* Progress bar */}
              <div>
                <div className="flex justify-between text-xs text-gray-600 mb-1">
                  <span>Progress: {p.progress_pct}%</span>
                  <span>Actual: {p.actual_reduction_kg} kg / Expected: {p.expected_reduction_kg} kg CO₂e</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className="bg-primary-600 h-2 rounded-full transition-all" style={{ width: `${p.progress_pct}%` }} />
                </div>
              </div>

              {/* Record Actual Reduction & Upload Evidence */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder="Actual kg CO₂e"
                    value={actualInputs[p.id] ?? ''}
                    onChange={(e) => setActualInputs({ ...actualInputs, [p.id]: e.target.value })}
                    className="border rounded-lg px-2.5 py-1 text-xs w-32"
                  />
                  <button
                    onClick={() => {
                      const val = Number(actualInputs[p.id]);
                      if (!Number.isFinite(val)) return;
                      updateProjectMut.mutate({
                        id: p.id,
                        payload: {
                          actual_reduction_kg: val,
                          status: p.status === 'planned' ? 'in_progress' : p.status,
                        },
                      });
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-gray-100 hover:bg-gray-200 rounded-lg"
                  >
                    Record Reduction
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg cursor-pointer">
                  <Upload size={13} /> Upload Evidence
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => handleEvidenceUpload(p.id, e.target.files?.[0])}
                  />
                </label>

                {Array.isArray(p.evidence_files) && p.evidence_files.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {p.evidence_files.map((ef, i) => (
                      <button
                        key={ef.file_id || i}
                        type="button"
                        onClick={() => downloadProjectEvidence(ef.url, ef.original_name)}
                        className="inline-flex items-center gap-1 text-xs text-primary-700 underline"
                      >
                        <FileText size={12} /> {ef.original_name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
