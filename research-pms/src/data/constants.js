/**
 * Shared domain constants for ResearchHub.
 *
 * Source of truth: project.md (business rules BR-*, data dictionary 3.5,
 * state chart 2.9, RBAC 3.8.4). Pages must never hard-code a status colour;
 * they go through <StatusBadge status=... /> which reads STATUS_TONE.
 */

/* ------------------------------------------------------------------ */
/* Roles & routing                                                     */
/* ------------------------------------------------------------------ */

export const ROLES = Object.freeze({
  STUDENT: 'student',
  ADVISOR: 'advisor',
  SUPERVISOR: 'advisor', // legacy alias – kept for backward compat
  EXAMINER: 'examiner',
  ADMIN: 'admin',
  SYSADMIN: 'sysadmin',
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.STUDENT]: 'Student',
  [ROLES.ADVISOR]: 'Advisor',
  [ROLES.EXAMINER]: 'Examiner',
  [ROLES.ADMIN]: 'Dept Administrator',
  [ROLES.SYSADMIN]: 'System Administrator',
});

/** Single source of truth for application paths (execution.md section 8). */
export const ROUTES = Object.freeze({
  login: '/login',
  forgot: '/forgot',
  app: '/app',

  // Role dashboards
  dashboardStudent: '/app/dashboard-student',
  dashboardAdvisor: '/app/dashboard-advisor',
  dashboardExaminer: '/app/dashboard-examiner',
  dashboardAdmin: '/app/dashboard-admin',
  dashboardSysadmin: '/app/dashboard-sysadmin',

  // Student
  projects: '/app/projects',
  historicalProjects: '/app/past-projects',
  projectDetail: (projectId = ':projectId') => `/app/projects/${projectId}`,
  submitTitle: '/app/submit-title',
  submitProposal: '/app/submit-proposal',
  progress: '/app/progress',
  documents: '/app/documents',
  group: '/app/group',

  // Advisor
  assignedProjects: '/app/assigned-projects',
  pendingProposals: '/app/pending-proposals',
  reviewProposal: (proposalId = ':proposalId') => `/app/review-proposal/${proposalId}`,
  progressReviews: '/app/progress-reviews',

  // Examiner
  evaluations: '/app/evaluations',
  evaluateProject: (projectId = ':projectId') => `/app/evaluations/${projectId}`,
  assessments: '/app/assessments',
  assessProject: (projectId = ':projectId') => `/app/assessments/${projectId}`,

  // Department administrator
  titleReviews: '/app/title-reviews',
  advisorAssignment: '/app/advisor-assignment',
  allProjects: '/app/all-projects',
  reports: '/app/reports',

  // System administrator
  users: '/app/users',
  auditLogs: '/app/audit-logs',
  systemSettings: '/app/system-settings',

  // Advisor / examiner <-> department admin
  departmentReports: '/app/department-reports',

  // Shared
  messages: '/app/messages',
  notifications: '/app/notifications',
  profile: '/app/profile',
  settings: '/app/settings',
});

/** Where each role lands after login (DashboardRouter / RoleRoute fallback). */
export const ROLE_HOME = Object.freeze({
  [ROLES.STUDENT]: ROUTES.dashboardStudent,
  [ROLES.ADVISOR]: ROUTES.dashboardAdvisor,
  [ROLES.EXAMINER]: ROUTES.dashboardExaminer,
  [ROLES.ADMIN]: ROUTES.dashboardAdmin,
  [ROLES.SYSADMIN]: ROUTES.dashboardSysadmin,
});

export const DEFAULT_DEPARTMENTS = Object.freeze([
  'Computer Science',
  'Information Systems',
  'Information Technology',
  'Software Engineering',
]);

export const DEPARTMENTS = [...DEFAULT_DEPARTMENTS];

export const setDepartments = (nextDepartments) => {
  const normalized = Array.from(new Set((Array.isArray(nextDepartments) ? nextDepartments : [])
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)));
  DEPARTMENTS.splice(0, DEPARTMENTS.length, ...normalized);
  return DEPARTMENTS;
};

/* ------------------------------------------------------------------ */
/* Status enums (BR-UM-004, BR-PS-002, BR-PS-004, BR-PM-002, BR-FP-003) */
/* ------------------------------------------------------------------ */

export const USER_STATUS = Object.freeze({
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  DELETED: 'Deleted',
});

export const TITLE_STATUS = Object.freeze({
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REVISION_REQUIRED: 'Revision Required',
  REJECTED: 'Rejected',
});

export const PROJECT_PHASE = Object.freeze({
  SENIOR_I: 'Senior I',
  SENIOR_II: 'Senior II',
});

export const ASSESSMENT_STATUS = Object.freeze({
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
});

/**
 * Official St. Mary's University senior project assessment criteria.
 * Advisor form OF/SMU/013:  Attendance 15% + Document 35% = 50%
 * Examiner form OF/UGP/014: Presentation 15% + Document 35% = 50%
 * Combined final mark: advisor 50 + examiner 50 = 100%, with a letter grade.
 * These are fixed by the university forms and are not editable in the UI;
 * the backend enforces the same rubric server-side.
 */
export const OFFICIAL_ASSESSMENT = Object.freeze({
  [ROLES.ADVISOR]: Object.freeze({
    formNumber: 'OF/SMU/013',
    formTitle: "Senior Project Evaluation Form (Advisor's)",
    allocation: 50,
    criteria: Object.freeze([
      Object.freeze({ id: 'attendance', label: 'Attendance', maxMark: 15, description: 'Attendance and participation during the project period (15%).' }),
      Object.freeze({ id: 'document', label: 'Document', maxMark: 35, description: 'Quality and completeness of the project document (35%).' }),
    ]),
  }),
  [ROLES.EXAMINER]: Object.freeze({
    formNumber: 'OF/UGP/014',
    formTitle: "Senior Project Evaluation Form (Examiner's)",
    allocation: 50,
    criteria: Object.freeze([
      Object.freeze({ id: 'presentation', label: 'Presentation', maxMark: 15, description: 'Presentation and defence of the project (15%).' }),
      Object.freeze({ id: 'document', label: 'Document', maxMark: 35, description: 'Quality and completeness of the project document (35%).' }),
    ]),
  }),
});

export const officialRubricFor = (role) =>
  (OFFICIAL_ASSESSMENT[role]?.criteria ?? []).map((criterion) => ({ ...criterion }));

/** Conventional letter-grade scale applied to the combined mark out of 100. */
export const gradeForMark = (finalMark) => {
  const mark = Number(finalMark);
  if (!Number.isFinite(mark)) return null;
  if (mark >= 90) return 'A';
  if (mark >= 80) return 'B';
  if (mark >= 70) return 'C';
  if (mark >= 60) return 'D';
  return 'F';
};

/* ------------------------------------------------------------------ */
/* Department reports (advisor/examiner <-> department admin)          */
/* ------------------------------------------------------------------ */

export const DEPT_REPORT_CATEGORY = Object.freeze({
  ASSESSMENT_ISSUE: 'assessment_issue',
  STUDENT_GROUP_ISSUE: 'student_group_issue',
  SCHEDULE_DEFENSE: 'schedule_defense',
  DOCUMENT_PROBLEM: 'document_problem',
  OTHER: 'other',
});

export const DEPT_REPORT_CATEGORY_LABELS = Object.freeze({
  [DEPT_REPORT_CATEGORY.ASSESSMENT_ISSUE]: 'Assessment issue',
  [DEPT_REPORT_CATEGORY.STUDENT_GROUP_ISSUE]: 'Student / group issue',
  [DEPT_REPORT_CATEGORY.SCHEDULE_DEFENSE]: 'Schedule / defense',
  [DEPT_REPORT_CATEGORY.DOCUMENT_PROBLEM]: 'Document problem',
  [DEPT_REPORT_CATEGORY.OTHER]: 'Other',
});

export const DEPT_REPORT_PRIORITY = Object.freeze({
  LOW: 'low',
  NORMAL: 'normal',
  HIGH: 'high',
  URGENT: 'urgent',
});

export const DEPT_REPORT_PRIORITY_LABELS = Object.freeze({
  [DEPT_REPORT_PRIORITY.LOW]: 'Low',
  [DEPT_REPORT_PRIORITY.NORMAL]: 'Normal',
  [DEPT_REPORT_PRIORITY.HIGH]: 'High',
  [DEPT_REPORT_PRIORITY.URGENT]: 'Urgent',
});

export const DEPT_REPORT_STATUS = Object.freeze({
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  RESOLVED: 'resolved',
});

export const DEPT_REPORT_STATUS_LABELS = Object.freeze({
  [DEPT_REPORT_STATUS.OPEN]: 'Open',
  [DEPT_REPORT_STATUS.IN_PROGRESS]: 'In progress',
  [DEPT_REPORT_STATUS.RESOLVED]: 'Resolved',
});

/**
 * Project lifecycle (state chart 2.9).
 * BR-PS-002 lists Draft..Closed; "Final Submitted" is added because the state
 * chart and the examiner workflow (UC-06) need a state between In Progress and Completed.
 */
export const PROJECT_STATUS = Object.freeze({
  DRAFT: 'Draft',
  PROPOSED: 'Proposed',
  APPROVED: 'Approved',
  IN_PROGRESS: 'In Progress',
  FINAL_SUBMITTED: 'Final Submitted',
  COMPLETED: 'Completed',
  CLOSED: 'Closed',
});

/** BR-PM-002 plus "Revision Required" (UC-03 alternative flow A1, state chart 2.9). */
export const PROPOSAL_STATUS = Object.freeze({
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  REVISION_REQUIRED: 'Revision Required',
  REJECTED: 'Rejected',
});

/**
 * BR-FP-003. UC-05 alternative flow A1 ("requires improvement") maps to REJECTED.
 */
export const PROGRESS_STATUS = Object.freeze({
  SUBMITTED: 'Submitted',
  REVIEWED: 'Reviewed',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
});

/** Project statuses that no longer count toward a advisor's workload. */
export const INACTIVE_PROJECT_STATUSES = Object.freeze([
  PROJECT_STATUS.COMPLETED,
  PROJECT_STATUS.CLOSED,
]);

/* ------------------------------------------------------------------ */
/* Audit log & notifications                                           */
/* ------------------------------------------------------------------ */

export const AUDIT_ACTION = Object.freeze({
  LOGIN: 'LOGIN',
  LOGOUT: 'LOGOUT',
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  SUBMIT: 'SUBMIT',
  APPROVE: 'APPROVE',
  REJECT: 'REJECT',
  REVISE: 'REVISE',
  ASSIGN: 'ASSIGN',
  UPLOAD: 'UPLOAD',
  EVALUATE: 'EVALUATE',
  ACTIVATE: 'ACTIVATE',
  DEACTIVATE: 'DEACTIVATE',
  EXPORT: 'EXPORT',
});

export const ENTITY_TYPE = Object.freeze({
  USER: 'User',
  TITLE: 'Title',
  PROJECT: 'Project',
  PROPOSAL: 'Proposal',
  DOCUMENT: 'Document',
  PROGRESS_REPORT: 'ProgressReport',
  FEEDBACK: 'Feedback',
  EVALUATION: 'Evaluation',
  SETTINGS: 'Settings',
  REPORT: 'Report',
  SESSION: 'Session',
  DEPARTMENT_REPORT: 'DepartmentReport',
});

export const NOTIFICATION_TYPE = Object.freeze({
  APPROVAL: 'approval',
  REVISION: 'revision',
  REJECTION: 'rejection',
  REVIEW: 'review',
  ASSIGNMENT: 'assignment',
  DEADLINE: 'deadline',
  EVALUATION: 'evaluation',
  MESSAGE: 'message',
  SYSTEM: 'system',
  DEPARTMENT_REPORT: 'department_report',
});

/* ------------------------------------------------------------------ */
/* Tones (execution.md section 3.1)                                    */
/* ------------------------------------------------------------------ */

export const TONES = Object.freeze([
  'neutral',
  'primary',
  'accent',
  'success',
  'warning',
  'danger',
  'info',
]);

/** Status / action label -> semantic tone. Consumed only by <StatusBadge />. */
export const STATUS_TONE = Object.freeze({
  // Title
  [TITLE_STATUS.PENDING]: 'warning',
  [TITLE_STATUS.REVISION_REQUIRED]: 'warning',
  // Shared between title, proposal and progress report
  Approved: 'success',
  Rejected: 'danger',
  Submitted: 'info',
  Reviewed: 'accent',
  // Project
  [PROJECT_STATUS.DRAFT]: 'neutral',
  [PROJECT_STATUS.PROPOSED]: 'info',
  [PROJECT_STATUS.IN_PROGRESS]: 'primary',
  [PROJECT_STATUS.FINAL_SUBMITTED]: 'accent',
  [PROJECT_STATUS.COMPLETED]: 'success',
  [PROJECT_STATUS.CLOSED]: 'neutral',
  // Proposal
  [PROPOSAL_STATUS.UNDER_REVIEW]: 'primary',
  [PROPOSAL_STATUS.REVISION_REQUIRED]: 'warning',
  // User
  [USER_STATUS.ACTIVE]: 'success',
  [USER_STATUS.INACTIVE]: 'neutral',
  [USER_STATUS.DELETED]: 'danger',
  // Audit actions
  [AUDIT_ACTION.LOGIN]: 'info',
  [AUDIT_ACTION.LOGOUT]: 'neutral',
  [AUDIT_ACTION.CREATE]: 'success',
  [AUDIT_ACTION.UPDATE]: 'primary',
  [AUDIT_ACTION.DELETE]: 'danger',
  [AUDIT_ACTION.SUBMIT]: 'info',
  [AUDIT_ACTION.APPROVE]: 'success',
  [AUDIT_ACTION.REJECT]: 'danger',
  [AUDIT_ACTION.REVISE]: 'warning',
  [AUDIT_ACTION.ASSIGN]: 'accent',
  [AUDIT_ACTION.UPLOAD]: 'primary',
  [AUDIT_ACTION.EVALUATE]: 'accent',
  [AUDIT_ACTION.ACTIVATE]: 'success',
  [AUDIT_ACTION.DEACTIVATE]: 'danger',
  [AUDIT_ACTION.EXPORT]: 'neutral',
  // Department reports
  Open: 'warning',
  'In progress': 'primary',
  Resolved: 'success',
  Urgent: 'danger',
  High: 'warning',
  Normal: 'neutral',
  Low: 'neutral',
});

export const ROLE_TONE = Object.freeze({
  [ROLES.STUDENT]: 'primary',
  [ROLES.ADVISOR]: 'accent',
  [ROLES.EXAMINER]: 'info',
  [ROLES.ADMIN]: 'warning',
  [ROLES.SYSADMIN]: 'neutral',
});

export const NOTIFICATION_TONE = Object.freeze({
  [NOTIFICATION_TYPE.APPROVAL]: 'success',
  [NOTIFICATION_TYPE.REVISION]: 'warning',
  [NOTIFICATION_TYPE.REJECTION]: 'danger',
  [NOTIFICATION_TYPE.REVIEW]: 'primary',
  [NOTIFICATION_TYPE.ASSIGNMENT]: 'accent',
  [NOTIFICATION_TYPE.DEADLINE]: 'warning',
  [NOTIFICATION_TYPE.EVALUATION]: 'accent',
  [NOTIFICATION_TYPE.MESSAGE]: 'info',
  [NOTIFICATION_TYPE.SYSTEM]: 'neutral',
  [NOTIFICATION_TYPE.DEPARTMENT_REPORT]: 'accent',
});

/* ------------------------------------------------------------------ */
/* Project lifecycle timeline (state chart 2.9)                        */
/* ------------------------------------------------------------------ */

export const LIFECYCLE_STAGES = Object.freeze([
  { id: 'title-submitted', label: 'Title Submitted', description: 'Title sent for department review.' },
  { id: 'title-approved', label: 'Title Approved', description: 'Department approved the title and created the project.' },
  { id: 'advisor-assigned', label: 'Advisor Assigned', description: 'A advisor is linked to the project.' },
  { id: 'proposal-submitted', label: 'Proposal Submitted', description: 'Full proposal sent for advisor review.' },
  { id: 'under-review', label: 'Under Review', description: 'Advisor is evaluating the proposal.' },
  { id: 'proposal-approved', label: 'Proposal Approved', description: 'Proposal accepted; development can begin.' },
  { id: 'in-progress', label: 'In Progress', description: 'Active development with periodic progress reports.' },
  { id: 'final-submitted', label: 'Final Submitted', description: 'Final project document submitted for examination.' },
  { id: 'evaluated', label: 'Evaluated & Closed', description: 'Examiner scored the project; lifecycle complete.' },
]);

/** Progress-report milestones; submitting one raises the project's progress to at least `progress`. */
export const MILESTONES = Object.freeze([
  { id: 'requirements', label: 'Requirement Analysis', progress: 15 },
  { id: 'design', label: 'System Design', progress: 35 },
  { id: 'development', label: 'Development', progress: 60 },
  { id: 'testing', label: 'Testing', progress: 80 },
  { id: 'documentation', label: 'Documentation & Deployment', progress: 95 },
]);

/* ------------------------------------------------------------------ */
/* Permissions (RBAC, section 3.8.4)                                   */
/* ------------------------------------------------------------------ */

export const PERMISSIONS = Object.freeze({
  [ROLES.STUDENT]: {
    allowed: [
      'Submit project titles',
      'Submit proposals',
      'Upload documents',
      'Submit progress reports',
      'View feedback and notifications',
    ],
    restricted: ['Cannot approve proposals', 'Cannot access other student projects', 'Cannot manage users'],
  },
  [ROLES.ADVISOR]: {
    allowed: [
      'Review proposals',
      'Approve or reject submissions',
      'Provide feedback',
      'Monitor assigned projects',
      'Review progress reports',
      'Send reports to the department admin',
    ],
    restricted: ['Cannot manage system users', 'Cannot modify administrative reports'],
  },
  [ROLES.EXAMINER]: {
    allowed: ['Access assigned projects', 'Evaluate final submissions', 'Submit scores and comments', 'Send reports to the department admin'],
    restricted: ['Cannot edit project submissions', 'Cannot manage proposals'],
  },
  [ROLES.ADMIN]: {
    allowed: [
      'Review project titles',
      'Assign advisors',
      'Generate reports',
      'Monitor project activities',
      'Manage project workflows',
      'Receive and resolve advisor/examiner reports',
    ],
    restricted: ['Cannot modify system configurations'],
  },
  [ROLES.SYSADMIN]: {
    allowed: [
      'Manage all users',
      'Configure system settings',
      'Manage permissions',
      'Access audit logs',
      'Monitor system security',
    ],
    restricted: ['Limited from modifying academic evaluations directly'],
  },
});

/* ------------------------------------------------------------------ */
/* Rules & limits                                                      */
/* ------------------------------------------------------------------ */

/** Section 3.5: maximum file size is 50 MB. */
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;

/** Proposal uploads accept PDF or DOCX only (UC-02 B1, section 3.8.7). */
export const PROPOSAL_FILE_EXTENSIONS = Object.freeze(['pdf', 'docx']);

/** General document uploads follow the data dictionary (TABLE 5). */
export const DOCUMENT_FILE_EXTENSIONS = Object.freeze(['pdf', 'doc', 'docx', 'txt', 'zip', 'rar']);

export const DOCUMENT_TYPES = Object.freeze(['Proposal', 'Progress Report', 'Final Thesis', 'Source Code']);

export const MIN_TITLE_LENGTH = 10;
export const MIN_ABSTRACT_LENGTH = 50;
/** TABLE 6: progress report content must be at least 100 characters. */
export const MIN_REPORT_LENGTH = 100;

/** Section 3.8.3.3: repeated invalid logins trigger a temporary lock. */
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCK_MINUTES = 15;

/** Default project length used when a title is approved (~16 weeks). */
export const DEFAULT_PROJECT_DURATION_DAYS = 112;
/** Days between expected progress reports (TABLE 6: monthly / bi-weekly). */
export const REPORT_INTERVAL_DAYS = 14;

/** Shared password for every seeded demo account; satisfies BR-UM-002. */
export const DEMO_PASSWORD = 'Demo@1234';
