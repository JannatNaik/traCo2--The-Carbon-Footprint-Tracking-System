import client from './client';

export const getGoals = () => client.get('/api/goals').then((r) => r.data);
export const updateGoals = (payload) => client.put('/api/goals', payload).then((r) => r.data);
export const getProjectTemplates = () => client.get('/api/goals/project-templates').then((r) => r.data);
export const getProjects = (params) => client.get('/api/goals/projects', { params }).then((r) => r.data);
export const createProject = (payload) => client.post('/api/goals/projects', payload).then((r) => r.data);
export const updateProject = (id, payload) => client.patch(`/api/goals/projects/${id}`, payload).then((r) => r.data);
export const deleteProject = (id) => client.delete(`/api/goals/projects/${id}`).then((r) => r.data);
export const uploadProjectEvidence = (id, formData) =>
  client.post(`/api/goals/projects/${id}/evidence`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then((r) => r.data);

export const downloadProjectEvidence = async (url, originalName) => {
  const res = await client.get(url, { responseType: 'blob' });
  const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = originalName || 'evidence';
  a.click();
  window.URL.revokeObjectURL(blobUrl);
};
