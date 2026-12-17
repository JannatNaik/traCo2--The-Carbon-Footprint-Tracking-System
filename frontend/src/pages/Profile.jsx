import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Camera, User, Building2, Leaf, Bell, Shield, Download, Trash2, Plus, KeyRound
} from 'lucide-react';
import {
  getUserSettings,
  uploadAvatar,
  updatePersonalSettings,
  changePassword,
  revokeSession,
  updateOrganizationSettings,
  uploadOrganizationLogo,
  addFacility,
  deleteFacility,
  addTeamMember,
  updateTeamMemberRole,
  deleteTeamMember,
  updateSustainabilitySettings,
  updateNotificationSettings,
  exportOrganizationData,
  getAuditHistory,
  submitDeletionRequest,
} from '../api/user';
import { useAuth } from '../context/AuthContext';
import { resolveApiUrl } from '../api/client';
import { useToast, ToastContainer } from '../components/Toast';
import LoadingSpinner from '../components/LoadingSpinner';

const TABS = [
  { id: 'personal', label: 'Personal', icon: User },
  { id: 'organization', label: 'Organization', icon: Building2 },
  { id: 'sustainability', label: 'Sustainability', icon: Leaf },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy & Access', icon: Shield },
];

export default function Profile() {
  const { updateUser } = useAuth();
  const { toasts, addToast } = useToast();
  const qc = useQueryClient();
  const avatarRef = useRef();
  const logoRef = useRef();
  const [activeTab, setActiveTab] = useState('personal');

  const { data: settings, isLoading } = useQuery({
    queryKey: ['user-settings'],
    queryFn: getUserSettings,
  });

  const { data: auditData } = useQuery({
    queryKey: ['user-audit-history'],
    queryFn: getAuditHistory,
    enabled: activeTab === 'privacy',
  });

  // Personal state
  const [personal, setPersonal] = useState({ name: '', email: '', phone: '', designation: '', location: '' });
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });

  // Org state
  const [orgForm, setOrgForm] = useState({
    name: '', type: '', industry_sector: '', website: '', country: '', state: '', city: '',
    business_address: '', electricity_meter_type: '', kwh_per_unit: 1, vehicle_type: '', fuel_type: '', vehicle_mileage_kmpl: '',
  });
  const [facForm, setFacForm] = useState({ name: '', type: 'Office', location: '' });
  const [teamForm, setTeamForm] = useState({ name: '', email: '', role: 'analyst' });

  // Sustainability state
  const [susForm, setSusForm] = useState({
    baseline_year: '',
    annual_reduction_target: '',
    emission_calculation_preference: 'location_based',
    emission_factor_region: 'India_CEA',
    reporting_preferences: '[]',
    scope_configuration: { scope_1: true, scope_2: true, scope_3: true },
  });

  // Notifications state
  const [notifs, setNotifs] = useState({});
  const [deleteReason, setDeleteReason] = useState('');

  useEffect(() => {
    if (!settings) return;
    setPersonal({
      name: settings.personal?.name || '',
      email: settings.personal?.email || '',
      phone: settings.personal?.phone || '',
      designation: settings.personal?.designation || '',
      location: settings.personal?.location || '',
    });
    setOrgForm({
      name: settings.organization?.name || '',
      type: settings.organization?.type || '',
      industry_sector: settings.organization?.industry_sector || '',
      website: settings.organization?.website || '',
      country: settings.organization?.country || '',
      state: settings.organization?.state || '',
      city: settings.organization?.city || '',
      business_address: settings.organization?.business_address || '',
      electricity_meter_type: settings.meter_and_vehicle?.electricity_meter_type || '',
      kwh_per_unit: settings.meter_and_vehicle?.kwh_per_unit ?? 1,
      vehicle_type: settings.meter_and_vehicle?.vehicle_type || '',
      fuel_type: settings.meter_and_vehicle?.fuel_type || '',
      vehicle_mileage_kmpl: settings.meter_and_vehicle?.vehicle_mileage_kmpl ?? '',
    });
    setSusForm({
      baseline_year: settings.sustainability?.baseline_year ?? '',
      annual_reduction_target: settings.sustainability?.annual_reduction_target || '',
      emission_calculation_preference: settings.sustainability?.emission_calculation_preference || 'location_based',
      emission_factor_region: settings.sustainability?.emission_factor_region || 'India_CEA',
      reporting_preferences: settings.sustainability?.reporting_preferences || '[]',
      scope_configuration: settings.sustainability?.scope_configuration || { scope_1: true, scope_2: true, scope_3: true },
    });
    setNotifs(settings.notifications || {});
  }, [settings]);

  const personalMut = useMutation({
    mutationFn: updatePersonalSettings,
    onSuccess: (res) => {
      updateUser({ name: res.personal.name });
      qc.invalidateQueries({ queryKey: ['user-settings'] });
      addToast('Personal settings saved', 'success');
    },
    onError: (e) => addToast(e?.response?.data?.error || 'Save failed', 'error'),
  });

  const pwMut = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      setPwForm({ current_password: '', new_password: '' });
      addToast('Password changed successfully', 'success');
    },
    onError: (e) => addToast(e?.response?.data?.error || 'Password change failed', 'error'),
  });

  const orgMut = useMutation({
    mutationFn: updateOrganizationSettings,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['user-settings'] });
      addToast('Organization settings saved', 'success');
    },
    onError: (e) => addToast(e?.response?.data?.error || 'Save failed', 'error'),
  });

  const susMut = useMutation({
    mutationFn: updateSustainabilitySettings,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['user-settings'] });
      addToast('Sustainability settings saved', 'success');
    },
  });

  const notifMut = useMutation({
    mutationFn: updateNotificationSettings,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['user-settings'] });
      addToast('Notification preferences updated', 'success');
    },
  });

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const res = await uploadAvatar(fd);
      updateUser({ profile_pic_url: res.data.profile_pic_url });
      qc.invalidateQueries({ queryKey: ['user-settings'] });
      addToast('Profile picture updated', 'success');
    } catch (_) {
      addToast('Avatar upload failed', 'error');
    }
  };

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    try {
      await uploadOrganizationLogo(fd);
      qc.invalidateQueries({ queryKey: ['user-settings'] });
      addToast('Company logo updated', 'success');
    } catch (_) {
      addToast('Logo upload failed', 'error');
    }
  };

  const handleExportData = async () => {
    try {
      const data = await exportOrganizationData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `traco2_organization_export_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      addToast('Organization data downloaded', 'success');
    } catch (_) {
      addToast('Export failed', 'error');
    }
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <ToastContainer toasts={toasts} />
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profile &amp; Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Manage personal details, organization configuration, sustainability preferences, notifications, and privacy.</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium ${
              activeTab === id ? 'bg-primary-50 text-primary-700 border border-primary-200' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {/* TAB 1: PERSONAL */}
      {activeTab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border p-6 space-y-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                {settings?.personal?.profile_pic_url ? (
                  <img src={resolveApiUrl(settings.personal.profile_pic_url)} alt="avatar" className="w-16 h-16 rounded-full object-cover border" />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 text-2xl font-bold">
                    {personal.name?.charAt(0) || 'U'}
                  </div>
                )}
                <button type="button" onClick={() => avatarRef.current?.click()} className="absolute -bottom-1 -right-1 p-1.5 bg-primary-600 text-white rounded-full">
                  <Camera size={12} />
                </button>
                <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
              </div>
              <div>
                <p className="font-semibold text-gray-900">{personal.name}</p>
                <p className="text-xs text-gray-500">{personal.email}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Full Name</label>
                <input value={personal.name} onChange={(e) => setPersonal({ ...personal, name: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
                <input value={personal.email} onChange={(e) => setPersonal({ ...personal, email: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
                <input value={personal.phone} onChange={(e) => setPersonal({ ...personal, phone: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Designation</label>
                <input value={personal.designation} onChange={(e) => setPersonal({ ...personal, designation: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Location</label>
                <input value={personal.location} onChange={(e) => setPersonal({ ...personal, location: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>
            <button onClick={() => personalMut.mutate(personal)} className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
              Save Personal Info
            </button>
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-xl border p-6 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2"><KeyRound size={16} /> Change Password</h3>
              <input type="password" placeholder="Current password" value={pwForm.current_password} onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              <input type="password" placeholder="New password (min 8 chars)" value={pwForm.new_password} onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              <button onClick={() => pwMut.mutate(pwForm)} className="px-4 py-2 bg-gray-900 text-white text-sm font-semibold rounded-lg">
                Update Password
              </button>
            </div>

            <div className="bg-white rounded-xl border p-6 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900">Active Sessions</h3>
              {(settings?.sessions || []).map((s) => (
                <div key={s.id} className="flex items-center justify-between text-xs bg-gray-50 rounded-lg p-3">
                  <div>
                    <p className="font-medium text-gray-800 truncate max-w-xs">{s.device}</p>
                    <p className="text-gray-400">Last active: {s.last_active_at ? new Date(s.last_active_at).toLocaleString() : 'Now'}</p>
                  </div>
                  {!s.is_current && s.id !== 'current' ? (
                    <button onClick={() => revokeSession(s.id).then(() => qc.invalidateQueries({ queryKey: ['user-settings'] }))} className="text-red-600 font-medium">
                      Revoke
                    </button>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 font-semibold">Current</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ORGANIZATION */}
      {activeTab === 'organization' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">Organization, Meter &amp; Vehicle Configuration</h3>
              <div>
                <button type="button" onClick={() => logoRef.current?.click()} className="px-3 py-1.5 text-xs bg-gray-100 hover:bg-gray-200 rounded-lg font-medium">
                  Upload Company Logo
                </button>
                <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input placeholder="Organization Name" value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="Industry Sector" value={orgForm.industry_sector} onChange={(e) => setOrgForm({ ...orgForm, industry_sector: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="Website" value={orgForm.website} onChange={(e) => setOrgForm({ ...orgForm, website: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="City" value={orgForm.city} onChange={(e) => setOrgForm({ ...orgForm, city: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="State" value={orgForm.state} onChange={(e) => setOrgForm({ ...orgForm, state: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="Country" value={orgForm.country} onChange={(e) => setOrgForm({ ...orgForm, country: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="Meter Type (e.g. smart)" value={orgForm.electricity_meter_type} onChange={(e) => setOrgForm({ ...orgForm, electricity_meter_type: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input type="number" step="0.1" placeholder="kWh per Unit" value={orgForm.kwh_per_unit} onChange={(e) => setOrgForm({ ...orgForm, kwh_per_unit: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="Vehicle Type (e.g. Fleet Van)" value={orgForm.vehicle_type} onChange={(e) => setOrgForm({ ...orgForm, vehicle_type: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input placeholder="Fuel Type (petrol/diesel/cng)" value={orgForm.fuel_type} onChange={(e) => setOrgForm({ ...orgForm, fuel_type: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
              <input type="number" step="0.1" placeholder="Mileage (km/L)" value={orgForm.vehicle_mileage_kmpl} onChange={(e) => setOrgForm({ ...orgForm, vehicle_mileage_kmpl: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
            </div>
            <button onClick={() => orgMut.mutate(orgForm)} className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
              Save Organization Settings
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Facilities */}
            <div className="bg-white rounded-xl border p-5 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900">Facilities</h3>
              <div className="flex gap-2">
                <input placeholder="Facility name" value={facForm.name} onChange={(e) => setFacForm({ ...facForm, name: e.target.value })} className="flex-1 border rounded-lg px-3 py-1.5 text-sm" />
                <button
                  onClick={() => addFacility(facForm).then(() => { setFacForm({ name: '', type: 'Office', location: '' }); qc.invalidateQueries({ queryKey: ['user-settings'] }); })}
                  className="px-3 py-1.5 bg-primary-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                >
                  <Plus size={14} /> Add
                </button>
              </div>
              {(settings?.facilities || []).map((f) => (
                <div key={f.id} className="flex items-center justify-between text-xs bg-gray-50 p-2.5 rounded-lg">
                  <span><strong>{f.name}</strong> ({f.type})</span>
                  <button onClick={() => deleteFacility(f.id).then(() => qc.invalidateQueries({ queryKey: ['user-settings'] }))} className="text-red-500">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {/* Devices */}
            <div className="bg-white rounded-xl border p-5 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900">Connected Devices ({(settings?.devices || []).length})</h3>
              {(settings?.devices || []).length === 0 ? (
                <p className="text-xs text-gray-400">No IoT devices linked yet.</p>
              ) : (
                settings.devices.map((d) => (
                  <div key={d.id} className="flex items-center justify-between text-xs bg-gray-50 p-2.5 rounded-lg">
                    <span><strong>{d.device_code}</strong> ({d.type})</span>
                    <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700">{d.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUSTAINABILITY */}
      {activeTab === 'sustainability' && (
        <div className="bg-white rounded-xl border p-6 space-y-4 max-w-2xl">
          <h3 className="text-sm font-semibold text-gray-900">Sustainability &amp; Calculation Preferences</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Baseline Year</label>
              <input type="number" value={susForm.baseline_year} onChange={(e) => setSusForm({ ...susForm, baseline_year: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Annual Reduction Target</label>
              <input value={susForm.annual_reduction_target} onChange={(e) => setSusForm({ ...susForm, annual_reduction_target: e.target.value })} placeholder="e.g. 25% by 2028" className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Emission Calculation Preference</label>
              <select value={susForm.emission_calculation_preference} onChange={(e) => setSusForm({ ...susForm, emission_calculation_preference: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm">
                <option value="location_based">Location-Based (Grid Avg)</option>
                <option value="market_based">Market-Based (PPAs / RECs)</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Emission Factor Region</label>
              <select value={susForm.emission_factor_region} onChange={(e) => setSusForm({ ...susForm, emission_factor_region: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm">
                <option value="India_CEA">India (CEA v18)</option>
                <option value="US_EPA">United States (EPA)</option>
                <option value="UK_DEFRA">United Kingdom (DEFRA)</option>
                <option value="EU_EEA">European Union (EEA)</option>
                <option value="IPCC_Global">IPCC Global Baseline</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-gray-600 mb-2">Scope Configuration</p>
            <div className="flex gap-4 text-sm">
              {['scope_1', 'scope_2', 'scope_3'].map((sc) => (
                <label key={sc} className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(susForm.scope_configuration?.[sc])}
                    onChange={(e) =>
                      setSusForm({
                        ...susForm,
                        scope_configuration: { ...susForm.scope_configuration, [sc]: e.target.checked },
                      })
                    }
                  />
                  <span className="capitalize">{sc.replace('_', ' ')}</span>
                </label>
              ))}
            </div>
          </div>

          <button onClick={() => susMut.mutate(susForm)} className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
            Save Sustainability Settings
          </button>
        </div>
      )}

      {/* TAB 4: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="bg-white rounded-xl border p-6 space-y-4 max-w-xl">
          <h3 className="text-sm font-semibold text-gray-900">Notification Preferences</h3>
          {[
            ['high_emission_alerts', 'High emission alerts'],
            ['device_offline_alerts', 'Device offline alerts'],
            ['monthly_reports', 'Monthly sustainability reports'],
            ['ai_recommendations', 'AI recommendation updates'],
            ['leaderboard_updates', 'TraCO2 Leaderboard updates'],
            ['newsletter_subscriptions', 'Green News & Newsletter subscriptions'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center justify-between py-2 border-b last:border-b-0 text-sm">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={Boolean(notifs[key])}
                onChange={(e) => setNotifs({ ...notifs, [key]: e.target.checked })}
              />
            </label>
          ))}
          <button onClick={() => notifMut.mutate(notifs)} className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
            Save Notification Preferences
          </button>
        </div>
      )}

      {/* TAB 5: PRIVACY & ACCESS */}
      {activeTab === 'privacy' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Team & Role Management */}
            <div className="bg-white rounded-xl border p-5 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900">Team Members &amp; Role Management</h3>
              <div className="flex flex-wrap gap-2">
                <input placeholder="Name" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} className="border rounded-lg px-2.5 py-1.5 text-xs flex-1" />
                <input placeholder="Email" value={teamForm.email} onChange={(e) => setTeamForm({ ...teamForm, email: e.target.value })} className="border rounded-lg px-2.5 py-1.5 text-xs flex-1" />
                <select value={teamForm.role} onChange={(e) => setTeamForm({ ...teamForm, role: e.target.value })} className="border rounded-lg px-2 py-1.5 text-xs">
                  <option value="admin">Admin</option>
                  <option value="sustainability_manager">Sustainability Manager</option>
                  <option value="analyst">Analyst</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  onClick={() => addTeamMember(teamForm).then(() => { setTeamForm({ name: '', email: '', role: 'analyst' }); qc.invalidateQueries({ queryKey: ['user-settings'] }); })}
                  className="px-3 py-1.5 bg-primary-600 text-white text-xs font-semibold rounded-lg"
                >
                  Invite
                </button>
              </div>
              {(settings?.team_members || []).map((m) => (
                <div key={m.id} className="flex items-center justify-between text-xs bg-gray-50 p-2.5 rounded-lg">
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-gray-400">{m.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={m.role}
                      onChange={(e) => updateTeamMemberRole(m.id, e.target.value).then(() => qc.invalidateQueries({ queryKey: ['user-settings'] }))}
                      className="border rounded px-2 py-1 text-xs"
                    >
                      <option value="admin">Admin</option>
                      <option value="sustainability_manager">Manager</option>
                      <option value="analyst">Analyst</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button onClick={() => deleteTeamMember(m.id).then(() => qc.invalidateQueries({ queryKey: ['user-settings'] }))} className="text-red-500">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Data Export & Deletion Request */}
            <div className="space-y-4">
              <div className="bg-white rounded-xl border p-5 space-y-3">
                <h3 className="text-sm font-semibold text-gray-900">Download Organization Data</h3>
                <p className="text-xs text-gray-500">Export a complete JSON archive of your organization profile, emissions, goals, projects, and settings.</p>
                <button onClick={handleExportData} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-xs font-semibold rounded-lg">
                  <Download size={14} /> Download Organization Data (JSON)
                </button>
              </div>

              <div className="bg-white rounded-xl border border-red-200 p-5 space-y-3">
                <h3 className="text-sm font-semibold text-red-700">Account Deletion Request</h3>
                {settings?.privacy?.deletion_request ? (
                  <p className="text-xs text-red-700">
                    Request submitted ({settings.privacy.deletion_request.status}) on {new Date(settings.privacy.deletion_request.requested_at).toLocaleDateString()}.
                  </p>
                ) : (
                  <>
                    <input
                      placeholder="Reason for deletion request..."
                      value={deleteReason}
                      onChange={(e) => setDeleteReason(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2 text-xs"
                    />
                    <button
                      onClick={() => submitDeletionRequest(deleteReason).then(() => { qc.invalidateQueries({ queryKey: ['user-settings'] }); addToast('Deletion request submitted', 'success'); })}
                      className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg"
                    >
                      Submit Account Deletion Request
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Audit History */}
          <div className="bg-white rounded-xl border p-5 space-y-3">
            <h3 className="text-sm font-semibold text-gray-900">Audit History</h3>
            <div className="max-h-60 overflow-y-auto divide-y text-xs">
              {(auditData?.audit_history || []).length === 0 ? (
                <p className="text-gray-400 py-4">No audit events recorded yet.</p>
              ) : (
                auditData.audit_history.map((a) => (
                  <div key={a.id} className="py-2 flex items-center justify-between">
                    <span><strong>{a.action.toUpperCase()}</strong> record #{a.record_id}</span>
                    <span className="text-gray-400">{a.created_at ? new Date(a.created_at).toLocaleString() : ''}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
