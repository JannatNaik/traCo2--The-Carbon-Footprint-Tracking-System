import client from './client';

export const getReport = (params) => client.get('/api/reports', { params });
export const exportCsv = (params) => client.get('/api/reports/export/csv', { params, responseType: 'blob' });
export const exportExcel = (params) => client.get('/api/reports/export/excel', { params, responseType: 'blob' });
export const exportPdf = (params) => client.get('/api/reports/export/pdf', { params, responseType: 'blob' });
export const getAnalyticsSuite = (params) => client.get('/api/reports/analytics-suite', { params }).then((r) => r.data);
export const generateAiReportSummary = (month) => client.post('/api/reports/ai-summary', { month }).then((r) => r.data);
