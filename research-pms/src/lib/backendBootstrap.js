/**
 * backendBootstrap.js
 * Loads all data from the backend APIs and returns a data object
 * that matches the shape expected by DataContext (same as createSeedData()).
 */
import api from '@/lib/api';
import { TOKEN_KEY } from '@/lib/api';

const safe = async (promise, fallback = []) => {
  try {
    const res = await promise;
    if (res?.ok === false) return fallback;
    // Backend returns { ok: true, data: [...] }
    if (res?.ok === true) return res.data ?? fallback;
    // Direct array/object
    return res ?? fallback;
  } catch { return fallback; }
};

function safeArr(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) return val.split(',').map(s => s.trim()).filter(Boolean);
  return [];
}

function normalizeUser(u) {
  if (!u) return u;
  return {
    ...u,
    status: u.status || 'Active',
    preferences: u.preferences && typeof u.preferences === 'object' ? u.preferences : {
      messageAlerts: true, proposalUpdates: true, deadlineReminders: true, emailNotifications: true,
    },
    expertise: safeArr(u.expertise),
    capacity: u.capacity ?? null,
    password: 'Demo@1234', // placeholder – frontend auth uses JWT, not in-memory lookup
  };
}

function normalizeProject(p) {
  if (!p) return p;
  return {
    ...p,
    memberIds: safeArr(p.memberIds),
    advisorHistory: safeArr(p.advisorHistory),
    nextReportDue: p.nextReportDue || null,
    completionDate: p.completionDate || null,
    finalScore: p.finalScore ?? null,
    adjustmentNote: p.adjustmentNote || null,
    adjustmentsForwardedAt: p.adjustmentsForwardedAt || null,
  };
}

function normalizeTitle(t) {
  if (!t) return t;
  return {
    ...t,
    memberIds: safeArr(t.memberIds),
    revisionHistory: safeArr(t.revisionHistory),
    proposal: t.proposal || {},
    // Backend mapTitle already maps submittedBy, reviewedBy
    submittedBy: t.submittedBy || t.submittedById,
    reviewedBy: t.reviewedBy || t.reviewedById || null,
  };
}

function normalizeProposal(p) {
  if (!p) return p;
  return {
    ...p,
    submittedBy: p.submittedBy || p.submittedById,
    reviewedBy: p.reviewedBy || p.reviewedById || null,
    documentId: p.documentId || null,
  };
}

function normalizeProgressReport(r) {
  if (!r) return r;
  return {
    ...r,
    submittedBy: r.submittedBy || r.submittedById,
    reviewedBy: r.reviewedBy || r.reviewedById || null,
    reviewNote: r.reviewNote || null,
    documentId: r.documentId || null,
  };
}

function normalizeDocument(d) {
  if (!d) return d;
  return {
    ...d,
    uploadedBy: d.uploadedBy || d.uploadedById,
  };
}

function normalizeMessage(m) {
  if (!m) return m;
  return {
    ...m,
    readBy: safeArr(m.readBy),
    type: m.type || 'text',
    attachment: m.attachment || null,
    meetingId: m.meetingId || null,
  };
}

function normalizeMeeting(m) {
  if (!m) return m;
  return {
    ...m,
    meetingId: m.meetingId || m.id,
    attendance: m.attendance || 'Pending',
    recordedBy: m.recordedBy || m.recordedById || null,
    time: m.time || null,
    notes: m.notes || '',
  };
}

function normalizeFeedback(f) {
  if (!f) return f;
  return {
    ...f,
    superseded: f.superseded || false,
    parentId: f.parentId || null,
    decision: f.decision || null,
  };
}

function normalizeEvaluation(e) {
  if (!e) return e;
  return {
    ...e,
    rubric: safeArr(e.rubric),
    studentAssessments: (e.studentAssessments && typeof e.studentAssessments === 'object') ? e.studentAssessments : {},
    comments: e.comments || '',
  };
}

function normalizeDepartmentReport(r) {
  if (!r) return r;
  return {
    ...r,
    replies: Array.isArray(r.replies) ? r.replies : [],
  };
}

function normalizeNotification(n) {
  if (!n) return n;
  return {
    ...n,
    isRead: n.isRead || false,
    sentDate: n.sentDate || n.createdAt || new Date().toISOString(),
  };
}

export async function loadBackendData() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;

  try {
    // Fire all requests in parallel
    const [
      meRes, usersRes, studentsRes, projectsRes, titlesRes, proposalsRes,
      reportsRes, docsRes, meetingsRes, evalRes,
      notifRes, auditRes, settingsRes, historicalRes, chatPrefsRes, deptReportsRes,
    ] = await Promise.allSettled([
      api.get('/auth/me'),
      api.get('/users?limit=500'),
      api.get('/users/students'),
      api.get('/projects?limit=500'),
      api.get('/titles?limit=500'),
      api.get('/proposals?limit=500'),
      api.get('/progress-reports?limit=500'),
      api.get('/documents?limit=500'),
      api.get('/meetings?limit=500'),
      api.get('/evaluations?limit=500'),
      api.get('/notifications?limit=500'),
      api.get('/audit-logs?limit=200'),
      api.get('/settings'),
      api.get('/historical-projects'),
      api.get('/messages/preferences'),
      api.get('/department-reports'),
    ]);

    const getVal = (settled, fallback = []) => {
      if (settled.status !== 'fulfilled') return fallback;
      const res = settled.value;
      if (res?.ok === false) return fallback;
      return res?.data ?? res ?? fallback;
    };

    const meUser = getVal(meRes, null);
    const rawUsers = getVal(usersRes, []);
    const rawStudents = getVal(studentsRes, []);
    const rawProjects = getVal(projectsRes, []);
    const rawTitles = getVal(titlesRes, []);
    const rawProposals = getVal(proposalsRes, []);
    const rawReports = getVal(reportsRes, []);
    const rawDocs = getVal(docsRes, []);
    const rawMeetings = getVal(meetingsRes, []);
    const rawEvals = getVal(evalRes, []);
    const rawNotif = getVal(notifRes, []);
    const rawAudit = getVal(auditRes, []);
    const rawSettings = getVal(settingsRes, {});
    const rawHistorical = getVal(historicalRes, []);
    const rawChatPrefs = getVal(chatPrefsRes, { pinnedChats: [], hiddenChats: [] });
    const rawDeptReports = getVal(deptReportsRes, []);

    // Load messages – fetch rooms then threads per room
    let messages = [];
    try {
      const roomsRes = await api.get('/messages');
      const rooms = roomsRes?.ok ? (roomsRes.data || []) : [];
      const threadPromises = rooms.map(room =>
        api.get(`/messages/${room.projectId}/${room.channel}?limit=100`)
          .then(r => (r?.ok ? (r.data?.messages || []) : []))
          .catch(() => [])
      );
      const threads = await Promise.all(threadPromises);
      messages = threads.flat().map(normalizeMessage);
    } catch { messages = []; }

    const rawProjArr = Array.isArray(rawProjects) ? rawProjects : rawProjects?.projects || [];
    const rawPropArr = Array.isArray(rawProposals) ? rawProposals : rawProposals?.proposals || [];

    // Load published results per visible project & feedback per proposal
    let feedback = [];
    let publishedResults = [];
    try {
      const [evalProjectRes, feedbackRes] = await Promise.all([
        Promise.all(
          rawProjArr.map((p) =>
            api.get(`/evaluations/${p.id}`)
              .then((r) => (r?.ok ? (r.data?.publishedResults || []) : []))
              .catch(() => []),
          ),
        ),
        Promise.all(
          rawPropArr.map((pr) =>
            api.get(`/proposals/${pr.id}/feedback`)
              .then((r) => (r?.ok ? (Array.isArray(r.data) ? r.data : []) : []))
              .catch(() => []),
          ),
        ),
      ]);
      publishedResults = evalProjectRes.flat();
      feedback = feedbackRes.flat().map(normalizeFeedback);
    } catch {
      publishedResults = [];
      feedback = [];
    }

    const baseUsers = (Array.isArray(rawUsers) ? rawUsers : rawUsers?.users || []).map(normalizeUser);
    const userMap = new Map(baseUsers.map(u => [u.id, u]));
    const addParticipant = (u) => {
      if (u && typeof u === 'object' && u.id && !userMap.has(u.id)) {
        userMap.set(u.id, normalizeUser(u));
      }
    };
    addParticipant(meUser);
    const studentArr = Array.isArray(rawStudents) ? rawStudents : [];
    studentArr.forEach(addParticipant);
    for (const p of rawProjArr) {
      addParticipant(p.owner);
      addParticipant(p.advisor);
      addParticipant(p.examiner);
      if (Array.isArray(p.members)) p.members.forEach(addParticipant);
    }
    for (const m of messages) {
      addParticipant(m.from);
    }
    const users = Array.from(userMap.values());
    const projects = rawProjArr.map(normalizeProject);
    const titles = (Array.isArray(rawTitles) ? rawTitles : rawTitles?.titles || []).map(normalizeTitle);
    const proposals = rawPropArr.map(normalizeProposal);
    const progressReports = (Array.isArray(rawReports) ? rawReports : rawReports?.reports || []).map(normalizeProgressReport);
    const documents = (Array.isArray(rawDocs) ? rawDocs : rawDocs?.documents || []).map(normalizeDocument);
    const meetings = (Array.isArray(rawMeetings) ? rawMeetings : rawMeetings?.meetings || []).map(normalizeMeeting);
    const evaluations = (Array.isArray(rawEvals) ? rawEvals : rawEvals?.evaluations || []).map(normalizeEvaluation);
    const notifications = (Array.isArray(rawNotif) ? rawNotif : rawNotif?.notifications || []).map(normalizeNotification);
    const auditLogs = Array.isArray(rawAudit) ? rawAudit : (rawAudit?.logs || []);
    const settings = (rawSettings && typeof rawSettings === 'object' && !Array.isArray(rawSettings))
      ? rawSettings : {};

    return {
      users,
      projects,
      titles,
      proposals,
      progressReports,
      documents,
      messages,
      meetings,
      feedback,
      evaluations,
      publishedResults,
      notifications,
      auditLogs,
      historicalProjects: Array.isArray(rawHistorical) ? rawHistorical : [],
      departmentReports: (Array.isArray(rawDeptReports) ? rawDeptReports : []).map(normalizeDepartmentReport),
      pinnedChats: Array.isArray(rawChatPrefs?.pinnedChats) ? rawChatPrefs.pinnedChats : [],
      hiddenChats: Array.isArray(rawChatPrefs?.hiddenChats) ? rawChatPrefs.hiddenChats : [],
      settings: {
        ...settings,
        departments: settings.departments || ['Computer Science', 'Information Systems', 'Information Technology', 'Software Engineering'],
        // Official St. Mary's forms fix the split at advisor 50 + examiner 50.
        gradingWeights: { advisor: 50, examiner: 50 },
        allowedFileTypes: Array.isArray(settings.allowedFileTypes) ? settings.allowedFileTypes : ['pdf', 'doc', 'docx', 'txt', 'zip'],
        maxFileSizeMb: settings.maxFileSizeMb ?? 50,
        sessionTimeoutMinutes: settings.sessionTimeoutMinutes ?? 30,
        maxLoginAttempts: settings.maxLoginAttempts ?? 5,
        passwordMinLength: settings.passwordMinLength ?? 8,
        backupSchedule: settings.backupSchedule || 'Daily',
        backupTime: settings.backupTime || '02:00',
        backupRetentionDays: settings.backupRetentionDays ?? 30,
        emailNotifications: settings.emailNotifications ?? true,
        deadlineReminders: settings.deadlineReminders ?? true,
        smtpHost: settings.smtpHost || '',
        smtpPort: settings.smtpPort || 587,
        smtpSecure: settings.smtpSecure ?? true,
      },
    };
  } catch (err) {
    console.warn('[Bootstrap] Failed to load backend data, falling back to seed data:', err);
    return null;
  }
}
