import client from './client';

export const getProfile = () => client.get('/api/user/profile');
export const updateProfile = (data) => client.put('/api/user/profile', data);
export const uploadAvatar = (formData) =>
  client.post('/api/user/profile/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } });

// Module 10 full settings
export const getUserSettings = () => client.get('/api/user/settings').then((r) => r.data);
export const updatePersonalSettings = (data) => client.put('/api/user/settings/personal', data).then((r) => r.data);
export const changePassword = (data) => client.post('/api/user/change-password', data).then((r) => r.data);
export const revokeSession = (id) => client.delete(`/api/user/sessions/${id}`).then((r) => r.data);

export const updateOrganizationSettings = (data) => client.put('/api/user/settings/organization', data).then((r) => r.data);
export const uploadOrganizationLogo = (formData) =>
  client.post('/api/user/organization/logo', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
export const addFacility = (data) => client.post('/api/user/facilities', data).then((r) => r.data);
export const deleteFacility = (id) => client.delete(`/api/user/facilities/${id}`).then((r) => r.data);

export const addTeamMember = (data) => client.post('/api/user/team', data).then((r) => r.data);
export const updateTeamMemberRole = (id, role) => client.patch(`/api/user/team/${id}/role`, { role }).then((r) => r.data);
export const deleteTeamMember = (id) => client.delete(`/api/user/team/${id}`).then((r) => r.data);

export const updateSustainabilitySettings = (data) => client.put('/api/user/settings/sustainability', data).then((r) => r.data);
export const updateNotificationSettings = (data) => client.put('/api/user/settings/notifications', data).then((r) => r.data);

export const exportOrganizationData = () => client.get('/api/user/export-data').then((r) => r.data);
export const getAuditHistory = () => client.get('/api/user/audit-history').then((r) => r.data);
export const submitDeletionRequest = (reason) => client.post('/api/user/deletion-request', { reason }).then((r) => r.data);
