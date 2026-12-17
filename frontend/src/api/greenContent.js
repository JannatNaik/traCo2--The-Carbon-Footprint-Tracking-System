import client from './client';

function adminHeaders() {
  const token = localStorage.getItem('adminToken');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Public endpoint
export const getPublicGreenHub = (params) =>
  client.get('/api/green-hub/public', { params }).then((r) => r.data);

// Admin CMS endpoints
export const adminGetStories = () =>
  client.get('/api/admin/green-content/stories', { headers: adminHeaders() }).then((r) => r.data);

export const adminCreateStory = (payload) =>
  client.post('/api/admin/green-content/stories', payload, { headers: adminHeaders() }).then((r) => r.data);

export const adminUpdateStory = (id, payload) =>
  client.patch(`/api/admin/green-content/stories/${id}`, payload, { headers: adminHeaders() }).then((r) => r.data);

export const adminDeleteStory = (id) =>
  client.delete(`/api/admin/green-content/stories/${id}`, { headers: adminHeaders() }).then((r) => r.data);

export const adminGetNews = () =>
  client.get('/api/admin/green-content/news', { headers: adminHeaders() }).then((r) => r.data);

export const adminCreateNews = (payload) =>
  client.post('/api/admin/green-content/news', payload, { headers: adminHeaders() }).then((r) => r.data);

export const adminUpdateNews = (id, payload) =>
  client.patch(`/api/admin/green-content/news/${id}`, payload, { headers: adminHeaders() }).then((r) => r.data);

export const adminDeleteNews = (id) =>
  client.delete(`/api/admin/green-content/news/${id}`, { headers: adminHeaders() }).then((r) => r.data);

export const adminUploadGreenImage = (formData) =>
  client.post('/api/admin/green-content/upload-image', formData, {
    headers: { ...adminHeaders(), 'Content-Type': 'multipart/form-data' },
  }).then((r) => r.data);
