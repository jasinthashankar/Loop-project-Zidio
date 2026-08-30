import api from './api';

export const feedbackService = {
  getFeedback: (params) => api.get('/feedback', { params }),
  getFeedbackById: (id) => api.get(`/feedback/${id}`),
  createFeedback: (data) => api.post('/feedback', data),
  updateFeedback: (id, data) => api.put(`/feedback/${id}`, data),
  deleteFeedback: (id) => api.delete(`/feedback/${id}`),
  reclassify: (id) => api.post(`/feedback/${id}/reclassify`),
  batchClassify: () => api.post('/feedback/batch-classify'),
  importCsv: (formData) => api.post('/feedback/import', formData, {
    headers: { 'Content-Type': undefined }
  }),
  simulate: (channel) => api.post('/feedback/simulate', { channel }),
};

export const dashboardService = {
  getSummary: () => api.get('/dashboard/summary'),
  getVolume: (days) => api.get('/dashboard/volume', { params: { days } }),
  getSentiment: (params) => api.get('/dashboard/sentiment', { params }),
  getThemes: () => api.get('/dashboard/themes'),
  getTrends: (days) => api.get('/dashboard/trends', { params: { days } }),
};

export const themeService = {
  getThemes: () => api.get('/themes'),
  getThemeById: (id) => api.get(`/themes/${id}`),
  getThemeFeedback: (id, params) => api.get(`/themes/${id}/feedback`, { params }),
  createTheme: (data) => api.post('/themes', data),
  updateTheme: (id, data) => api.put(`/themes/${id}`, data),
};

export const askService = {
  ask: (question) => api.post('/ask', { question }),
};

export const reportService = {
  generateReport: (data) => api.post('/reports/generate', data),
  getReports: () => api.get('/reports'),
  getReportById: (id) => api.get(`/reports/${id}`),
};

export const workspaceService = {
  getCurrent: () => api.get('/workspaces/current'),
  updateCurrent: (data) => api.put('/workspaces/current', data),
  getMembers: () => api.get('/workspaces/members'),
  updateMemberRole: (id, role) => api.put(`/workspaces/members/${id}/role`, { role }),
  removeMember: (id) => api.delete(`/workspaces/members/${id}`),
};

export const authService = {
  updateProfile: (data) => api.put('/auth/profile', data),
};
