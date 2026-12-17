import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, UserPlus, Shield, Building2, Trash2, Copy } from 'lucide-react';
import {
  getTeamMembers,
  createTeamInvitation,
  updateTeamMember,
  deleteTeamMember,
  revokeInvitation,
} from '../api/team';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast, ToastContainer } from '../components/Toast';

export default function TeamManagement() {
  const qc = useQueryClient();
  const { toasts, addToast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', role: 'analyst', facility_ids: [] });

  const { data, isLoading } = useQuery({
    queryKey: ['team-members'],
    queryFn: getTeamMembers,
  });

  const inviteMut = useMutation({
    mutationFn: createTeamInvitation,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['team-members'] });
      addToast('Invitation created', 'success');
      setForm({ name: '', email: '', role: 'analyst', facility_ids: [] });
    },
    onError: (e) => addToast(e?.response?.data?.error || 'Failed to invite', 'error'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }) => updateTeamMember(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['team-members'] });
      addToast('Member permissions updated', 'success');
    },
  });

  if (isLoading) return <LoadingSpinner />;

  const roles = data?.roles || [];
  const facilities = data?.facilities || [];
  const members = data?.members || [];
  const invitations = data?.invitations || [];

  const toggleInviteFacility = (fid) => {
    const exists = form.facility_ids.includes(fid);
    setForm({
      ...form,
      facility_ids: exists ? form.facility_ids.filter((id) => id !== fid) : [...form.facility_ids, fid],
    });
  };

  return (
    <div className="space-y-6">
      <ToastContainer toasts={toasts} />
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Users className="text-primary-600" size={24} /> Team &amp; Role Management
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Invite team members, assign organization roles, and configure facility-level permissions.
        </p>
      </div>

      {/* Role Permissions Matrix */}
      <div className="bg-white rounded-xl border p-5">
        <h2 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <Shield size={16} className="text-primary-600" /> Organization Roles &amp; Permissions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {roles.map((r) => (
            <div key={r.key} className="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <p className="font-semibold text-xs text-gray-900">{r.label}</p>
              <p className="text-[11px] text-gray-500 mt-1">{r.description}</p>
              <div className="flex flex-wrap gap-1 mt-2">
                {r.permissions.map((p) => (
                  <span key={p} className="px-1.5 py-0.5 text-[10px] rounded bg-primary-50 text-primary-700">
                    {p}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Invite Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          inviteMut.mutate(form);
        }}
        className="bg-white rounded-xl border p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <UserPlus size={16} /> Invite Team Member
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input required placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <input required type="email" placeholder="Work Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="border rounded-lg px-3 py-2 text-sm">
            {roles.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
        </div>

        {facilities.length > 0 && (
          <div>
            <p className="text-xs font-medium text-gray-600 mb-1.5 flex items-center gap-1">
              <Building2 size={13} /> Facility-Level Access (optional; required for Facility Manager)
            </p>
            <div className="flex flex-wrap gap-3">
              {facilities.map((f) => (
                <label key={f.id} className="inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={form.facility_ids.includes(f.id)}
                    onChange={() => toggleInviteFacility(f.id)}
                  />
                  {f.name}
                </label>
              ))}
            </div>
          </div>
        )}

        <button type="submit" disabled={inviteMut.isPending} className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
          Send Invitation
        </button>
      </form>

      {/* Active Members & Pending Invitations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border p-5 space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Active Members ({members.length})</h3>
          {members.length === 0 ? (
            <p className="text-xs text-gray-400">No active team members yet.</p>
          ) : (
            members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 p-3 rounded-lg text-xs">
                <div>
                  <p className="font-semibold text-gray-900">{m.name}</p>
                  <p className="text-gray-500">{m.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={m.role}
                    onChange={(e) => updateMut.mutate({ id: m.id, payload: { role: e.target.value } })}
                    className="border rounded px-2 py-1 text-xs"
                  >
                    {roles.map((r) => (
                      <option key={r.key} value={r.key}>{r.label}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => deleteTeamMember(m.id).then(() => qc.invalidateQueries({ queryKey: ['team-members'] }))}
                    className="text-red-500 p-1"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-xl border p-5 space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Invitations ({invitations.length})</h3>
          {invitations.length === 0 ? (
            <p className="text-xs text-gray-400">No pending invitations.</p>
          ) : (
            invitations.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between gap-2 bg-gray-50 p-3 rounded-lg text-xs">
                <div>
                  <p className="font-semibold text-gray-900">{inv.name} ({inv.email})</p>
                  <p className="text-gray-500">Role: {inv.role} • Status: {inv.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => { navigator.clipboard?.writeText(inv.invite_token); addToast('Invite token copied', 'success'); }}
                    className="text-primary-600 p-1"
                    title="Copy invite token"
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    onClick={() => revokeInvitation(inv.id).then(() => qc.invalidateQueries({ queryKey: ['team-members'] }))}
                    className="text-red-500 p-1"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
