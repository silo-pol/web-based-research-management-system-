/**
 * API service layer – one function per backend operation.
 * All functions return { ok: true, data } or { ok: false, error, code }
 * matching the shape DataContext expects.
 */
import api from './api';

// ── Helpers ───────────────────────────────────────────────────────
const wrap = async (promise) => {
  try {
    const res = await promise;
    // Backend already returns { ok, data } – just pass through
    return res;
  } catch (err) {
    return err?.ok === false ? err : { ok: false, error: String(err) };
  }
};

// ── Auth ──────────────────────────────────────────────────────────
export const authService = {
  login: (email, password) => wrap(api.post('/auth/login', { email, password })),
  me: () => wrap(api.get('/auth/me')),
  logout: (token) =>
    wrap(
      api.post(
        '/auth/logout',
        {},
        token ? { headers: { Authorization: `Bearer ${token}` } } : {},
      ),
    ).catch(() => ({ ok: true })),
  changePassword: (currentPassword, newPassword) =>
    wrap(api.post('/auth/change-password', { currentPassword, newPassword })),
};

// ── Users ─────────────────────────────────────────────────────────
export const userService = {
  list: (params) => wrap(api.get('/users', { params })),
  get: (id) => wrap(api.get(`/users/${id}`)),
  me: () => wrap(api.get('/users/me')),
  update: (id, data) => wrap(api.patch(`/users/${id}`, data)),
  create: (data) => wrap(api.post('/users', data)),
  setStatus: (id, status) => wrap(api.patch(`/users/${id}/status`, { status })),
  delete: (id) => wrap(api.delete(`/users/${id}`)),
};

// ── Projects ──────────────────────────────────────────────────────
export const projectService = {
  list: (params) => wrap(api.get('/projects', { params })),
  get: (id) => wrap(api.get(`/projects/${id}`)),
  assignAdvisor: (id, advisorId) =>
    wrap(api.patch(`/projects/${id}/assign-advisor`, { advisorId })),
  assignExaminer: (id, examinerId) =>
    wrap(api.patch(`/projects/${id}/assign-examiner`, { examinerId })),
  finalSubmit: (id, documentId) =>
    wrap(api.post(`/projects/${id}/final-submit`, { documentId })),
  updateGroup: (id, memberIds) =>
    wrap(api.patch(`/projects/${id}/update-group`, { memberIds })),
  forwardAdjustments: (id) =>
    wrap(api.patch(`/projects/${id}/forward-adjustments`)),
  updateProgress: (id, progress) =>
    wrap(api.patch(`/projects/${id}`, { progress })),
};

// ── Titles ────────────────────────────────────────────────────────
export const titleService = {
  list: (params) => wrap(api.get('/titles', { params })),
  get: (id) => wrap(api.get(`/titles/${id}`)),
  submit: (data) => wrap(api.post('/titles', data)),
  review: (id, decision, reviewerId, reason, selectedTitleId) =>
    wrap(api.patch(`/titles/${id}/review`, { decision, reviewerId, reason, selectedTitleId })),
};

// ── Proposals ─────────────────────────────────────────────────────
export const proposalService = {
  list: (params) => wrap(api.get('/proposals', { params })),
  get: (id) => wrap(api.get(`/proposals/${id}`)),
  getForProject: (projectId) => wrap(api.get('/proposals', { params: { projectId } })),
  submit: (data) => wrap(api.post('/proposals', data)),
  review: (id, decision, comment) =>
    wrap(api.patch(`/proposals/${id}/review`, { decision, comment })),
  getFeedback: (proposalId) => wrap(api.get(`/proposals/${proposalId}/feedback`)),
  addFeedback: (proposalId, data) => wrap(api.post(`/proposals/${proposalId}/feedback`, data)),
};

// ── Progress Reports ──────────────────────────────────────────────
export const progressService = {
  list: (params) => wrap(api.get('/progress-reports', { params })),
  get: (id) => wrap(api.get(`/progress-reports/${id}`)),
  submit: (data) => wrap(api.post('/progress-reports', data)),
  review: (id, decision, note) =>
    wrap(api.patch(`/progress-reports/${id}/review`, { decision, note })),
};

// ── Documents ─────────────────────────────────────────────────────
export const documentService = {
  list: (projectId) => wrap(api.get('/documents', { params: { projectId } })),
  upload: (projectId, file, metadata) => {
    const form = new FormData();
    form.append('file', file);
    form.append('projectId', projectId);
    if (metadata?.description) form.append('description', metadata.description);
    if (metadata?.documentType) form.append('documentType', metadata.documentType);
    return wrap(api.post('/documents/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  download: (id) => `/api/documents/${id}/download`,
  delete: (id) => wrap(api.delete(`/documents/${id}`)),
};

// ── Notifications ─────────────────────────────────────────────────
export const notificationService = {
  list: () => wrap(api.get('/notifications')),
  markRead: (id) => wrap(api.patch(`/notifications/${id}/read`)),
  markAllRead: () => wrap(api.patch('/notifications/read-all')),
};

// ── Messages ──────────────────────────────────────────────────────
export const messageService = {
  listRooms: () => wrap(api.get('/messages')),
  getThread: (projectId, channel) =>
    wrap(api.get(`/messages/${projectId}/${channel}`)),
  send: (projectId, channel, body, attachment = null) =>
    wrap(api.post(`/messages/${projectId}/${channel}`, { body, attachment })),
  markRead: (projectId, channel) =>
    wrap(api.patch(`/messages/${projectId}/${channel}/read`)),
  getPreferences: () => wrap(api.get('/messages/preferences')),
  togglePin: (projectId, channel) =>
    wrap(api.post(`/messages/${projectId}/${channel}/pin`)),
  // System-admin-only manual end-of-semester chat clearing.
  clearPreview: (scope) =>
    wrap(api.get('/messages/admin/clear-preview', { params: { scope } })),
  exportArchive: (scope) =>
    wrap(api.get('/messages/admin/archive', { params: { scope } })),
  clearChats: (scope, confirmation) =>
    wrap(api.post('/messages/admin/clear', { scope, confirmation })),
};

// ── Meetings ──────────────────────────────────────────────────────
export const meetingService = {
  list: (params) => wrap(api.get('/meetings', { params })),
  record: (data) => wrap(api.post('/meetings', data)),
  groupAlert: (data) => wrap(api.post('/meetings/group-alert', data)),
  saveAttendance: (meetingId, attendanceByStudent) =>
    wrap(api.patch(`/meetings/${meetingId}/attendance`, { attendanceByStudent })),
};

// ── Evaluations ───────────────────────────────────────────────────
export const evaluationService = {
  list: (params) => wrap(api.get('/evaluations', { params })),
  get: (id) => wrap(api.get(`/evaluations/${id}`)),
  getForProject: (projectId) => wrap(api.get('/evaluations', { params: { projectId } })),
  save: (data) => wrap(api.post('/evaluations', data)),
  update: (id, data) => wrap(api.patch(`/evaluations/${id}`, data)),
  submit: (id) => wrap(api.patch(`/evaluations/${id}/submit`)),
  publish: (projectId) => wrap(api.post(`/evaluations/publish/${projectId}`)),
};

// ── Reports ───────────────────────────────────────────────────────
export const reportService = {
  overview: () => wrap(api.get('/reports/overview')),
  projects: (params) => wrap(api.get('/reports/projects', { params })),
  advisors: () => wrap(api.get('/reports/advisors')),
  recordActivity: (action, detail) =>
    wrap(api.post('/reports/activity', { action, detail })),
};

// ── Historical / Past Projects ────────────────────────────────────
export const historicalProjectService = {
  list: () => wrap(api.get('/historical-projects')),
  save: (data) =>
    data?.id
      ? wrap(api.patch(`/historical-projects/${data.id}`, data))
      : wrap(api.post('/historical-projects', data)),
  importCsv: (rows) => wrap(api.post('/historical-projects/import', { rows })),
  uploadDocument: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return wrap(api.post(`/historical-projects/${id}/document`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }));
  },
  documentUrl: (id) => `/api/historical-projects/${id}/document`,
};

// ── Users (admin) ─────────────────────────────────────────────────
export const adminService = {
  listUsers: (params) => wrap(api.get('/users', { params })),
  createUser: (data) => wrap(api.post('/users', data)),
  updateUser: (id, data) => wrap(api.patch(`/users/${id}`, data)),
  setUserStatus: (id, status) => wrap(api.patch(`/users/${id}/status`, { status })),
  deleteUser: (id) => wrap(api.delete(`/users/${id}`)),
};

// ── Audit logs ────────────────────────────────────────────────────
export const auditService = {
  list: (params) => wrap(api.get('/audit-logs', { params })),
};

// ── Settings ──────────────────────────────────────────────────────
export const settingsService = {
  get: () => wrap(api.get('/settings')),
  update: (data) => wrap(api.patch('/settings', data)),
};

// ── AI ────────────────────────────────────────────────────────────
export const aiService = {
  checkTitle: (titleText, abstractText, titleId) =>
    wrap(api.post('/ai/check-title', { titleText, abstractText, titleId })),
  suggestTitles: (titleText, similarTitles) =>
    wrap(
      api.post('/ai/suggest-titles', {
        currentTitle: titleText,
        similarTitles,
        context:
          Array.isArray(similarTitles) && similarTitles.length
            ? `Existing similar titles: ${similarTitles.join('; ')}`
            : '',
      }),
    ),
  chat: (message, conversationId) =>
    wrap(api.post('/ai/chat', { message, conversationId })),
  getChatHistory: (conversationId) =>
    wrap(api.get(`/ai/chat/${conversationId}`)),
  listConversations: () => wrap(api.get('/ai/conversations')),
};

// ── Plagiarism ────────────────────────────────────────────────────
export const plagiarismService = {
  analyze: (projectId, file) => {
    const form = new FormData();
    form.append('file', file);
    form.append('projectId', projectId);
    return wrap(api.post('/plagiarism/analyze', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    }));
  },
  getReport: (reportId) => wrap(api.get(`/plagiarism/reports/${reportId}`)),
  listReports: (projectId) =>
    wrap(api.get(`/plagiarism/project/${projectId}`)),
  updateReview: (reportId, data) =>
    wrap(api.patch(`/plagiarism/reports/${reportId}/review`, data)),
};

// ── Video ─────────────────────────────────────────────────────────
export const videoService = {
  createRoom: (projectId, topic) =>
    wrap(api.post('/video/rooms', { projectId, topic })),
  joinRoom: (roomId) => wrap(api.post(`/video/rooms/${roomId}/join`)),
  getRoom: (roomId) => wrap(api.get(`/video/rooms/${roomId}`)),
  getActiveRoom: (projectId) =>
    wrap(api.get(`/video/rooms/project/${projectId}`)),
  endRoom: (roomId) => wrap(api.patch(`/video/rooms/${roomId}/end`)),
};

// ── Department reports (advisor/examiner <-> department admin) ────
export const departmentReportService = {
  list: (params) => wrap(api.get('/department-reports', { params })),
  get: (id) => wrap(api.get(`/department-reports/${id}`)),
  create: (data) => wrap(api.post('/department-reports', data)),
  reply: (id, body) => wrap(api.post(`/department-reports/${id}/replies`, { body })),
  setStatus: (id, status) => wrap(api.patch(`/department-reports/${id}/status`, { status })),
};
