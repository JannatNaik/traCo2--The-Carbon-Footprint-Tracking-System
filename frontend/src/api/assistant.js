import client from './client';

export const getAssistantAnalytics = (params) =>
  client.get('/api/assistant/analytics', { params }).then((r) => r.data);

export const analyzeWithAi = () =>
  client.post('/api/assistant/analyze').then((r) => r.data);

export const getAiRecommendations = (params) =>
  client.get('/api/assistant/recommendations', { params }).then((r) => r.data);

export const updateRecommendationStatus = (id, payload) =>
  client.patch(`/api/assistant/recommendations/${id}/status`, payload).then((r) => r.data);

export const explainMonthlyReport = (month) =>
  client.post('/api/assistant/monthly-report', { month }).then((r) => r.data);

export const askAssistant = (question) =>
  client.post('/api/assistant/ask', { question }).then((r) => r.data);

export const runWhatIfScenario = (payload) =>
  client.post('/api/assistant/what-if', payload).then((r) => r.data);
