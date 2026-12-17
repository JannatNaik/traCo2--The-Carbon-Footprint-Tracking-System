import client from './client';

export const getTeamMembers = () => client.get('/api/team/members').then((r) => r.data);
export const createTeamInvitation = (payload) => client.post('/api/team/invitations', payload).then((r) => r.data);
export const updateTeamMember = (id, payload) => client.patch(`/api/team/members/${id}`, payload).then((r) => r.data);
export const deleteTeamMember = (id) => client.delete(`/api/team/members/${id}`).then((r) => r.data);
export const revokeInvitation = (id) => client.delete(`/api/team/invitations/${id}`).then((r) => r.data);
