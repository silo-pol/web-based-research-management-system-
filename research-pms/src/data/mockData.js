/**
 * Seed data for the in-memory store (execution.md section 5).
 *
 * `createSeedData()` returns a fresh, independent dataset on every call so the
 * DataProvider can own and mutate its copy without touching shared state.
 * Every date is derived from `now`, so relative timestamps ("2h ago") and
 * deadlines always look current no matter when the app is opened.
 *
 * SECURITY NOTE: demo accounts store a plain-text password because this is a
 * frontend-only prototype with no backend. A real deployment must store only a
 * salted hash (bcrypt, section 3.5) and never ship credentials to the browser.
 */

import {
  AUDIT_ACTION,
  DEFAULT_DEPARTMENTS,
  DEMO_PASSWORD,
  DOCUMENT_FILE_EXTENSIONS,
  ENTITY_TYPE,
  MAX_FILE_SIZE_BYTES,
  NOTIFICATION_TYPE,
  PROJECT_PHASE,
  PROGRESS_STATUS,
  PROJECT_STATUS,
  PROPOSAL_STATUS,
  ROLES,
  ROUTES,
  TITLE_STATUS,
  USER_STATUS,
} from '@/data/constants';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MB = 1024 * 1024;

const MIME_PDF = 'application/pdf';
const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Per-user notification preferences (Settings page toggles). */
export const DEFAULT_USER_PREFERENCES = Object.freeze({
  emailNotifications: true,
  proposalUpdates: true,
  deadlineReminders: true,
  messageAlerts: true,
});

/** System-wide settings shown on the SystemSettings page (section 3.8). */
export const DEFAULT_SETTINGS = Object.freeze({
  passwordMinLength: 8,
  sessionTimeoutMinutes: 30,
  maxLoginAttempts: 5,
  loginLockMinutes: 15,
  backupSchedule: 'Daily',
  backupTime: '02:00',
  backupRetentionDays: 30,
  maxFileSizeMb: MAX_FILE_SIZE_BYTES / MB,
  allowedFileTypes: DOCUMENT_FILE_EXTENSIONS,
  smtpHost: 'smtp.smu.edu.et',
  smtpPort: 587,
  smtpSecure: true,
  emailNotifications: true,
  deadlineReminders: true,
  escalationAfterDays: 7,
});

/**
 * @param {number} [now=Date.now()] reference time used for every relative date
 */
export function createSeedData(now = Date.now()) {
  const ago = (days, hours = 0) => new Date(now - days * DAY - hours * HOUR).toISOString();
  const fromNow = (days) => new Date(now + days * DAY).toISOString();
  const dateOnly = (iso) => iso.slice(0, 10);

  const makeUser = (user) => ({
    phone: '',
    status: USER_STATUS.ACTIVE,
    password: DEMO_PASSWORD,
    preferences: { ...DEFAULT_USER_PREFERENCES },
    expertise: [],
    capacity: null,
    ...user,
  });

  /* ---------------------------------------------------------------- */
  /* Users (TABLE 1)                                                   */
  /* ---------------------------------------------------------------- */
  const users = [
    // Students: the proposal's authors first, then four further students.
    makeUser({ id: 'u-yohannes', name: 'Yohannes Gebre', email: 'yohannes.gebre@student.smu.edu.et', role: ROLES.STUDENT, department: 'Computer Science', idNumber: 'RCD/0571/2015', phone: '+251 91 100 0101', avatarColor: '#1d4ed8', lastLogin: ago(0, 2), createdAt: ago(200) }),
    makeUser({ id: 'u-esrael', name: 'Esrael Bekele', email: 'esrael.bekele@student.smu.edu.et', role: ROLES.STUDENT, department: 'Computer Science', idNumber: 'RCD/0207/2015', phone: '+251 91 100 0102', avatarColor: '#0d9488', lastLogin: ago(1, 4), createdAt: ago(200) }),
    makeUser({ id: 'u-saymen', name: 'Saymen Wendwosen', email: 'saymen.wendwosen@student.smu.edu.et', role: ROLES.STUDENT, department: 'Computer Science', idNumber: 'RCD/0539/2015', phone: '+251 91 100 0103', avatarColor: '#7c3aed', lastLogin: ago(0, 6), createdAt: ago(200) }),
    makeUser({ id: 'u-michael', name: 'Michael Biruk', email: 'michael.biruk@student.smu.edu.et', role: ROLES.STUDENT, department: 'Computer Science', idNumber: 'RCD/0565/2015', phone: '+251 91 100 0104', avatarColor: '#db2777', lastLogin: ago(2), createdAt: ago(200) }),
    makeUser({ id: 'u-hana', name: 'Hana Tadesse', email: 'hana.tadesse@student.smu.edu.et', role: ROLES.STUDENT, department: 'Information Systems', idNumber: 'RCD/0312/2015', phone: '+251 91 100 0105', avatarColor: '#d97706', lastLogin: ago(9), createdAt: ago(210) }),
    makeUser({ id: 'u-dawit', name: 'Dawit Mulugeta', email: 'dawit.mulugeta@student.smu.edu.et', role: ROLES.STUDENT, department: 'Software Engineering', idNumber: 'RCD/0123/2015', phone: '+251 91 100 0106', avatarColor: '#0369a1', lastLogin: ago(5), createdAt: ago(210) }),
    makeUser({ id: 'u-selam', name: 'Selam Kebede', email: 'selam.kebede@student.smu.edu.et', role: ROLES.STUDENT, department: 'Computer Science', idNumber: 'RCD/0418/2015', phone: '+251 91 100 0107', avatarColor: '#15803d', lastLogin: ago(1), createdAt: ago(190) }),
    makeUser({ id: 'u-marta', name: 'Marta Alemu', email: 'marta.alemu@student.smu.edu.et', role: ROLES.STUDENT, department: 'Information Technology', idNumber: 'RCD/0456/2015', phone: '+251 91 100 0108', avatarColor: '#64748b', lastLogin: ago(3), createdAt: ago(190) }),

    // Advisors (capacity = maximum concurrent projects)
    makeUser({ id: 'u-alemayehu', name: 'Dr. Alemayehu Tesfaye', email: 'alemayehu.tesfaye@smu.edu.et', role: ROLES.ADVISOR, department: 'Computer Science', idNumber: 'SUP/0012', phone: '+251 91 200 0201', avatarColor: '#1d4ed8', expertise: ['Web Engineering', 'Databases', 'Software Architecture'], capacity: 5, lastLogin: ago(0, 1), createdAt: ago(400) }),
    makeUser({ id: 'u-meron', name: 'Dr. Meron Haile', email: 'meron.haile@smu.edu.et', role: ROLES.ADVISOR, department: 'Information Systems', idNumber: 'SUP/0027', phone: '+251 91 200 0202', avatarColor: '#0d9488', expertise: ['Machine Learning', 'Natural Language Processing', 'Data Analytics'], capacity: 4, lastLogin: ago(1), createdAt: ago(400) }),
    makeUser({ id: 'u-biniam', name: 'Mr. Biniam Girma', email: 'biniam.girma@smu.edu.et', role: ROLES.ADVISOR, department: 'Software Engineering', idNumber: 'SUP/0034', phone: '+251 91 200 0203', avatarColor: '#7c3aed', expertise: ['Mobile Development', 'Cloud Computing', 'Cybersecurity'], capacity: 5, lastLogin: ago(3), createdAt: ago(380) }),

    // Examiner, department administrator, system administrator
    makeUser({ id: 'u-samuel', name: 'Dr. Samuel Wolde', email: 'samuel.wolde@smu.edu.et', role: ROLES.EXAMINER, department: 'Computer Science', idNumber: 'EXM/0005', phone: '+251 91 300 0301', avatarColor: '#d97706', lastLogin: ago(2), createdAt: ago(420) }),
    makeUser({ id: 'u-rahel', name: 'Dr. Rahel Mekonnen', email: 'rahel.mekonnen@smu.edu.et', role: ROLES.ADMIN, department: 'Computer Science', idNumber: 'ADM/0001', phone: '+251 91 400 0401', avatarColor: '#db2777', lastLogin: ago(0, 4), createdAt: ago(500) }),
    makeUser({ id: 'u-kidus', name: 'Kidus Abera', email: 'kidus.abera@smu.edu.et', role: ROLES.SYSADMIN, department: 'Information Technology', idNumber: 'SYS/0001', phone: '+251 91 500 0501', avatarColor: '#334155', lastLogin: ago(0, 8), createdAt: ago(600) }),
  ];

  /* ---------------------------------------------------------------- */
  /* Title submissions (TABLE 2)                                       */
  /* ---------------------------------------------------------------- */
  const titles = [
    {
      id: 't-1', projectId: 'p-1', submittedBy: 'u-yohannes', memberIds: ['u-esrael'],
      title: 'Web-Based University Research Project Management, Tracking and Approval System',
      abstract: "A centralized web platform that digitizes title submission, advisor review, progress tracking, evaluation and reporting for senior projects at St. Mary's University, replacing paper and email based processes.",
      status: TITLE_STATUS.APPROVED, submittedDate: ago(78), reviewedDate: ago(75), reviewedBy: 'u-rahel', rejectionReason: null,
    },
    {
      id: 't-2', projectId: 'p-2', submittedBy: 'u-hana', memberIds: [],
      title: 'Amharic Sentiment Analysis for Social Media Using Deep Learning',
      abstract: 'A deep learning model that classifies the sentiment of Amharic social media posts, supported by a curated labelled corpus and an evaluation against classical machine learning baselines.',
      status: TITLE_STATUS.APPROVED, submittedDate: ago(152), reviewedDate: ago(150), reviewedBy: 'u-rahel', rejectionReason: null,
    },
    {
      id: 't-3', projectId: 'p-3', submittedBy: 'u-dawit', memberIds: [],
      title: 'Smart Campus Attendance Tracking Using QR Codes and Geofencing',
      abstract: 'A mobile and web attendance system that validates student presence with rotating QR codes and campus geofencing to reduce proxy attendance and manual roll-call time.',
      status: TITLE_STATUS.APPROVED, submittedDate: ago(122), reviewedDate: ago(120), reviewedBy: 'u-rahel', rejectionReason: null,
    },
    {
      id: 't-4', projectId: 'p-4', submittedBy: 'u-selam', memberIds: [],
      title: 'AI-Assisted Course Recommendation System for University Students',
      abstract: 'A recommender system that suggests elective courses to students based on academic history, interests and career goals, helping advisors give faster and more consistent guidance.',
      status: TITLE_STATUS.APPROVED, submittedDate: ago(22), reviewedDate: ago(20), reviewedBy: 'u-rahel', rejectionReason: null,
    },
    {
      id: 't-5', projectId: 'p-5', submittedBy: 'u-marta', memberIds: [],
      title: 'Mobile-Based Telemedicine Appointment System for Rural Clinics',
      abstract: 'A lightweight mobile application that lets rural patients book appointments, receive reminders and request remote consultations with clinic staff over unreliable network connections.',
      status: TITLE_STATUS.APPROVED, submittedDate: ago(5), reviewedDate: ago(3), reviewedBy: 'u-rahel', rejectionReason: null,
    },
    {
      id: 't-6', projectId: null, submittedBy: 'u-saymen', memberIds: [],
      title: 'Online Voting System for University Student Union Elections',
      abstract: 'A secure web-based voting platform for student union elections with identity verification, one-vote-per-student enforcement and transparent, auditable result tallying.',
      status: TITLE_STATUS.PENDING, submittedDate: ago(2), reviewedDate: null, reviewedBy: null, rejectionReason: null,
    },
    {
      id: 't-7', projectId: null, submittedBy: 'u-michael', memberIds: [],
      title: 'Library Book Finder Mobile Application',
      abstract: 'A small mobile application that shows students whether a book is available in the university library and on which shelf it can be found.',
      status: TITLE_STATUS.REJECTED, submittedDate: ago(9), reviewedDate: ago(6), reviewedBy: 'u-rahel',
      rejectionReason: 'The scope is too narrow for a senior project. Broaden the objectives or add a research component, then resubmit.',
    },
  ];

  /* ---------------------------------------------------------------- */
  /* Projects (TABLE 3)                                                */
  /* ---------------------------------------------------------------- */
  const projects = [
    {
      id: 'p-1', seniorProjectId: 'sp-1', phase: PROJECT_PHASE.SENIOR_I, titleId: 't-1', title: titles[0].title, description: titles[0].abstract,
      status: PROJECT_STATUS.IN_PROGRESS, department: 'Computer Science',
      ownerId: 'u-yohannes', memberIds: ['u-esrael'], leadId: 'u-yohannes',
      advisorId: 'u-alemayehu', examinerId: null,
      advisorHistory: [{ advisorId: 'u-alemayehu', assignedBy: 'u-rahel', assignedAt: ago(72) }],
      approvedDate: ago(75), startDate: dateOnly(ago(70)), endDate: dateOnly(fromNow(42)), completionDate: null,
      finalScore: null, progress: 60,
      // Last report was 16 days ago, so the next one is 2 days overdue (UC-05 E1 demo).
      nextReportDue: ago(2), createdAt: ago(75), updatedAt: ago(1),
    },
    {
      id: 'p-2', seniorProjectId: 'sp-2', phase: PROJECT_PHASE.SENIOR_I, titleId: 't-2', title: titles[1].title, description: titles[1].abstract,
      status: PROJECT_STATUS.COMPLETED, department: 'Information Systems',
      ownerId: 'u-hana', memberIds: [], leadId: 'u-hana',
      advisorId: 'u-meron', examinerId: 'u-samuel',
      advisorHistory: [{ advisorId: 'u-meron', assignedBy: 'u-rahel', assignedAt: ago(148) }],
      approvedDate: ago(150), startDate: dateOnly(ago(145)), endDate: dateOnly(ago(15)), completionDate: ago(10),
      finalScore: 88, progress: 100,
      nextReportDue: null, createdAt: ago(150), updatedAt: ago(10),
    },
    {
      id: 'p-3', seniorProjectId: 'sp-3', phase: PROJECT_PHASE.SENIOR_I, titleId: 't-3', title: titles[2].title, description: titles[2].abstract,
      status: PROJECT_STATUS.FINAL_SUBMITTED, department: 'Software Engineering',
      ownerId: 'u-dawit', memberIds: [], leadId: 'u-dawit',
      advisorId: 'u-meron', examinerId: 'u-samuel',
      advisorHistory: [{ advisorId: 'u-meron', assignedBy: 'u-rahel', assignedAt: ago(118) }],
      approvedDate: ago(120), startDate: dateOnly(ago(115)), endDate: dateOnly(fromNow(5)), completionDate: null,
      finalScore: null, progress: 100,
      nextReportDue: null, createdAt: ago(120), updatedAt: ago(5),
    },
    {
      id: 'p-4', seniorProjectId: 'sp-4', phase: PROJECT_PHASE.SENIOR_I, titleId: 't-4', title: titles[3].title, description: titles[3].abstract,
      status: PROJECT_STATUS.PROPOSED, department: 'Computer Science',
      ownerId: 'u-selam', memberIds: [], leadId: 'u-selam',
      advisorId: 'u-alemayehu', examinerId: null,
      advisorHistory: [{ advisorId: 'u-alemayehu', assignedBy: 'u-rahel', assignedAt: ago(19) }],
      approvedDate: ago(20), startDate: dateOnly(ago(18)), endDate: dateOnly(fromNow(94)), completionDate: null,
      finalScore: null, progress: 0,
      nextReportDue: null, createdAt: ago(20), updatedAt: ago(2),
    },
    {
      id: 'p-5', seniorProjectId: 'sp-5', phase: PROJECT_PHASE.SENIOR_I, titleId: 't-5', title: titles[4].title, description: titles[4].abstract,
      status: PROJECT_STATUS.APPROVED, department: 'Information Technology',
      ownerId: 'u-marta', memberIds: [], leadId: 'u-marta',
      advisorId: null, examinerId: null, advisorHistory: [],
      approvedDate: ago(3), startDate: dateOnly(ago(3)), endDate: dateOnly(fromNow(109)), completionDate: null,
      finalScore: null, progress: 0,
      nextReportDue: null, createdAt: ago(3), updatedAt: ago(3),
    },
  ];

  const seniorTwoProjects = projects.map((project) => ({
    ...structuredClone(project),
    id: `${project.id}-senior-ii`,
    phase: PROJECT_PHASE.SENIOR_II,
    parentPhaseId: project.id,
    status: PROJECT_STATUS.DRAFT,
    approvedDate: null,
    startDate: null,
    endDate: null,
    submissionDeadline: null,
    completionDate: null,
    finalScore: null,
    progress: 0,
    nextReportDue: null,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  }));
  projects.push(...seniorTwoProjects);

  /* ---------------------------------------------------------------- */
  /* Proposals (TABLE 4), including the p-1 v1 -> v2 revision chain     */
  /* ---------------------------------------------------------------- */
  const proposals = [
    {
      id: 'pr-1', projectId: 'p-1', version: 1, status: PROPOSAL_STATUS.REVISION_REQUIRED,
      title: titles[0].title,
      summary: 'A role-based web platform that manages the senior project lifecycle from title submission to final evaluation.',
      objectives: 'Digitize submissions, structure advisor review, track progress and generate administrative reports.',
      methodology: 'Agile iterative development with React on the frontend and a REST backend.',
      scope: 'Five user roles covering title, proposal, progress, evaluation and reporting workflows.',
      timeline: '11 weeks across planning, analysis, design, development, testing, deployment and documentation.',
      submittedBy: 'u-yohannes', submittedDate: ago(66), reviewedBy: 'u-alemayehu', reviewedDate: ago(60), documentId: 'd-1',
    },
    {
      id: 'pr-2', projectId: 'p-1', version: 2, status: PROPOSAL_STATUS.APPROVED,
      title: titles[0].title,
      summary: 'A role-based web platform that manages the senior project lifecycle from title submission to final evaluation, with proposal versioning, audit logging and analytics for administrators.',
      objectives: '1) Online proposal submission with version history. 2) Structured advisor review with documented feedback. 3) Advisor assignment based on workload. 4) Progress tracking and rubric-based evaluation. 5) Administrative reporting and audit trail.',
      methodology: 'Agile-inspired iterative process: requirement analysis with stakeholders, UML modelling, incremental implementation per module, and unit, integration and user acceptance testing.',
      scope: 'Students, advisors, examiners, department administrators and system administrators. Excludes funding, publication management and native mobile applications.',
      timeline: 'Planning (1 week), requirements (2), design (3), development (4), testing (2), deployment (1), documentation (2).',
      submittedBy: 'u-yohannes', submittedDate: ago(55), reviewedBy: 'u-alemayehu', reviewedDate: ago(52), documentId: 'd-2',
    },
    {
      id: 'pr-3', projectId: 'p-2', version: 1, status: PROPOSAL_STATUS.APPROVED,
      title: titles[1].title,
      summary: 'Build and evaluate a deep learning classifier for Amharic social media sentiment.',
      objectives: 'Create a labelled corpus, train transformer and LSTM models, and compare them with classical baselines.',
      methodology: 'Data collection, annotation with inter-annotator agreement, model training and cross-validated evaluation.',
      scope: 'Positive, negative and neutral sentiment of Amharic posts from public platforms.',
      timeline: 'Fourteen weeks from corpus creation to final evaluation.',
      submittedBy: 'u-hana', submittedDate: ago(140), reviewedBy: 'u-meron', reviewedDate: ago(135), documentId: 'd-3',
    },
    {
      id: 'pr-4', projectId: 'p-3', version: 1, status: PROPOSAL_STATUS.APPROVED,
      title: titles[2].title,
      summary: 'A QR and geofence based attendance system for lecture halls.',
      objectives: 'Reduce proxy attendance, automate attendance records and provide instructors with live summaries.',
      methodology: 'Prototype-driven development with field tests in two lecture halls.',
      scope: 'Mobile application for students and a web dashboard for instructors.',
      timeline: 'Twelve weeks including a two-week pilot.',
      submittedBy: 'u-dawit', submittedDate: ago(110), reviewedBy: 'u-meron', reviewedDate: ago(105), documentId: 'd-4',
    },
    {
      id: 'pr-5', projectId: 'p-4', version: 1, status: PROPOSAL_STATUS.UNDER_REVIEW,
      title: titles[3].title,
      summary: 'A hybrid recommender that combines collaborative filtering with rule-based prerequisites.',
      objectives: 'Recommend electives that fit prerequisites, interests and graduation requirements.',
      methodology: 'Collect anonymized enrollment data, build and compare recommenders, and validate with academic advisors.',
      scope: "Undergraduate Computer Science electives at St. Mary's University.",
      timeline: 'Twelve weeks from data preparation to advisor validation.',
      submittedBy: 'u-selam', submittedDate: ago(2), reviewedBy: null, reviewedDate: null, documentId: 'd-5',
    },
  ];

  /* ---------------------------------------------------------------- */
  /* Documents (TABLE 5)                                               */
  /* ---------------------------------------------------------------- */
  const doc = (id, projectId, uploadedBy, name, documentType, mimeType, fileSize, uploadedDate, description) => ({
    id,
    projectId,
    uploadedBy,
    name,
    documentType,
    mimeType,
    fileSize: Math.round(fileSize),
    uploadedDate,
    description,
    // BR-DM-002: file paths are unique, so the document id is part of the path.
    path: `/uploads/${projectId}/${id}-${name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')}`,
  });

  const documents = [
    doc('d-1', 'p-1', 'u-yohannes', 'Proposal_v1.pdf', 'Proposal', MIME_PDF, 1.8 * MB, ago(66), 'Initial proposal submission.'),
    doc('d-2', 'p-1', 'u-yohannes', 'Proposal_v2.pdf', 'Proposal', MIME_PDF, 2.1 * MB, ago(55), 'Revised proposal addressing advisor feedback.'),
    doc('d-3', 'p-2', 'u-hana', 'Sentiment_Proposal.pdf', 'Proposal', MIME_PDF, 1.5 * MB, ago(140), 'Approved proposal.'),
    doc('d-4', 'p-3', 'u-dawit', 'Attendance_Proposal.pdf', 'Proposal', MIME_PDF, 1.3 * MB, ago(110), 'Approved proposal.'),
    doc('d-5', 'p-4', 'u-selam', 'Course_Recommender_Proposal.docx', 'Proposal', MIME_DOCX, 0.9 * MB, ago(2), 'Proposal awaiting advisor review.'),
    doc('d-6', 'p-1', 'u-yohannes', 'Progress_Report_3_Draft.docx', 'Progress Report', MIME_DOCX, 0.6 * MB, ago(16), 'Draft with development screenshots.'),
    doc('d-7', 'p-2', 'u-hana', 'Final_Thesis.pdf', 'Final Thesis', MIME_PDF, 4.6 * MB, ago(24), 'Final report submitted for examination.'),
    doc('d-8', 'p-3', 'u-dawit', 'Final_Thesis.pdf', 'Final Thesis', MIME_PDF, 5.2 * MB, ago(5), 'Final report submitted for examination.'),
  ];

  /* ---------------------------------------------------------------- */
  /* Progress reports (TABLE 6)                                        */
  /* ---------------------------------------------------------------- */
  const progressReports = [
    {
      id: 'rep-1', projectId: 'p-1', proposalId: 'pr-2', milestone: 'Requirement Analysis',
      content: 'Completed stakeholder interviews with students, advisors and administrators and consolidated the functional and non-functional requirements into the SRS draft.',
      challenges: 'Advisors had limited availability for interviews.',
      nextSteps: 'Finalize use case specifications and begin system design.',
      submittedBy: 'u-yohannes', reportDate: ago(44), status: PROGRESS_STATUS.APPROVED, late: false,
      reviewedBy: 'u-alemayehu', reviewedDate: ago(42), reviewNote: 'Good coverage of stakeholder needs. Proceed to design.', documentId: null,
    },
    {
      id: 'rep-2', projectId: 'p-1', proposalId: 'pr-2', milestone: 'System Design',
      content: 'Produced the use case, activity, sequence and state chart diagrams, the logical ER diagram and the UI prototypes for the nine core screens.',
      challenges: 'Aligning the proposal status model with the lifecycle state chart took longer than planned.',
      nextSteps: 'Set up the project structure and start implementing the frontend modules.',
      submittedBy: 'u-yohannes', reportDate: ago(30), status: PROGRESS_STATUS.REVIEWED, late: false,
      reviewedBy: 'u-alemayehu', reviewedDate: ago(28), reviewNote: 'Design is consistent. Keep the data dictionary in sync with the ER diagram.', documentId: null,
    },
    {
      id: 'rep-3', projectId: 'p-1', proposalId: 'pr-2', milestone: 'Development',
      content: 'Implemented the design system, authentication, the student and advisor workflows and the in-memory data layer. Started the examiner and administrator dashboards.',
      challenges: 'Responsive tables needed a separate card layout for small screens.',
      nextSteps: 'Complete reporting and analytics, then begin integration testing.',
      submittedBy: 'u-yohannes', reportDate: ago(16), status: PROGRESS_STATUS.SUBMITTED, late: false,
      reviewedBy: null, reviewedDate: null, reviewNote: null, documentId: 'd-6',
    },
    {
      id: 'rep-4', projectId: 'p-3', proposalId: 'pr-4', milestone: 'Testing',
      content: 'Ran the two-week pilot in two lecture halls with 80 students, fixed geofence drift on older phones and documented the test results for the final report.',
      challenges: 'GPS accuracy varied inside concrete buildings.',
      nextSteps: 'Finalize the thesis document and submit for examination.',
      submittedBy: 'u-dawit', reportDate: ago(30), status: PROGRESS_STATUS.APPROVED, late: false,
      reviewedBy: 'u-meron', reviewedDate: ago(28), reviewNote: 'Solid pilot results. Include the geofence tuning details in the report.', documentId: null,
    },
  ];

  /* ---------------------------------------------------------------- */
  /* Feedback (TABLE 7); parentId makes replies threaded                */
  /* ---------------------------------------------------------------- */
  const feedback = [
    {
      id: 'f-1', proposalId: 'pr-1', projectId: 'p-1', userId: 'u-alemayehu', parentId: null,
      decision: PROPOSAL_STATUS.REVISION_REQUIRED, superseded: false, createdDate: ago(60),
      content: 'The objectives are clear, but the methodology does not describe how testing and user acceptance will be carried out, and the scope does not state what is excluded. Please expand both sections and resubmit.',
    },
    {
      id: 'f-2', proposalId: 'pr-1', projectId: 'p-1', userId: 'u-yohannes', parentId: 'f-1',
      decision: null, superseded: false, createdDate: ago(59),
      content: 'Thank you for the feedback. We will add a testing strategy and an explicit list of exclusions in version 2.',
    },
    {
      id: 'f-3', proposalId: 'pr-2', projectId: 'p-1', userId: 'u-alemayehu', parentId: null,
      decision: PROPOSAL_STATUS.APPROVED, superseded: false, createdDate: ago(52),
      content: 'Version 2 addresses all of the earlier concerns. The testing plan and scope exclusions are now explicit. Approved; you may begin development.',
    },
  ];

  /* ---------------------------------------------------------------- */
  /* Evaluator assessments and published individual results.             */
  /* ---------------------------------------------------------------- */
  const evaluations = [
    {
      id: 'ev-p2-advisor', projectId: 'p-2', evaluatorId: 'u-meron', evaluatorRole: 'advisor', allocation: 50,
      status: 'Submitted', rubric: [{ id: 'attendance', label: 'Attendance', maxMark: 15, description: 'Attendance and participation during the project period (15%).' }, { id: 'document', label: 'Document', maxMark: 35, description: 'Quality and completeness of the project document (35%).' }],
      studentAssessments: { 'u-hana': { marks: { attendance: 13, document: 29 }, feedback: 'Clear research framing and thoughtful analysis.' } },
      submittedAt: ago(10), comments: '',
    },
    {
      id: 'ev-p2-examiner', projectId: 'p-2', evaluatorId: 'u-samuel', evaluatorRole: 'examiner', allocation: 50,
      status: 'Submitted', rubric: [{ id: 'presentation', label: 'Presentation', maxMark: 15, description: 'Presentation and defence of the project (15%).' }, { id: 'document', label: 'Document', maxMark: 35, description: 'Quality and completeness of the project document (35%).' }],
      studentAssessments: { 'u-hana': { marks: { presentation: 14, document: 32 }, feedback: 'Strong corpus construction and a clear comparison of transformer and LSTM models.' } },
      submittedAt: ago(10), comments: '',
    },
  ];
  const publishedResults = [{
    id: 'result-p2-hana',
    projectId: 'p-2',
    studentId: 'u-hana',
    advisorMark: 42,
    examinerMark: 46,
    finalMark: 88,
    grade: 'B',
    advisorFeedback: 'Clear research framing and thoughtful analysis.',
    examinerFeedback: 'Strong corpus construction and a clear comparison of transformer and LSTM models.',
    overallFeedback: 'The error analysis could be deeper, but the report and defense were well organized.',
    publishedAt: ago(10),
  }];

  /* ---------------------------------------------------------------- */
  /* Notifications (TABLE 9)                                           */
  /* ---------------------------------------------------------------- */
  const ntf = (id, userId, type, message, link, sentDate, isRead = false) => ({ id, userId, type, message, link, sentDate, isRead });

  const notifications = [
    ntf('n-1', 'u-yohannes', NOTIFICATION_TYPE.DEADLINE, 'Your progress report was due 2 days ago. Please submit it as soon as possible.', ROUTES.progress, ago(0, 3)),
    ntf('n-2', 'u-yohannes', NOTIFICATION_TYPE.MESSAGE, 'Dr. Alemayehu Tesfaye sent you a message.', ROUTES.messages, ago(1)),
    ntf('n-3', 'u-yohannes', NOTIFICATION_TYPE.APPROVAL, 'Proposal v2 was approved. You may begin development.', ROUTES.projectDetail('p-1'), ago(52), true),
    ntf('n-4', 'u-yohannes', NOTIFICATION_TYPE.REVISION, 'A revision was requested on proposal v1.', ROUTES.projectDetail('p-1'), ago(60), true),
    ntf('n-5', 'u-esrael', NOTIFICATION_TYPE.APPROVAL, 'Proposal v2 for your group project was approved.', ROUTES.projectDetail('p-1'), ago(52), true),
    ntf('n-6', 'u-saymen', NOTIFICATION_TYPE.SYSTEM, 'Your title "Online Voting System for University Student Union Elections" is awaiting department review.', ROUTES.dashboardStudent, ago(2)),
    ntf('n-7', 'u-michael', NOTIFICATION_TYPE.REJECTION, 'Your title "Library Book Finder Mobile Application" was rejected. Review the reason and resubmit.', ROUTES.submitTitle, ago(6)),
    ntf('n-8', 'u-hana', NOTIFICATION_TYPE.EVALUATION, 'Your Senior I project result was published: 88/100.', ROUTES.projectDetail('p-2'), ago(10), true),
    ntf('n-9', 'u-dawit', NOTIFICATION_TYPE.ASSIGNMENT, 'Your final submission was received and an examiner has been assigned.', ROUTES.projectDetail('p-3'), ago(5), true),
    ntf('n-10', 'u-selam', NOTIFICATION_TYPE.REVIEW, 'Your proposal was submitted and is awaiting advisor review.', ROUTES.projectDetail('p-4'), ago(2), true),
    ntf('n-11', 'u-marta', NOTIFICATION_TYPE.APPROVAL, 'Your title was approved. A advisor will be assigned shortly.', ROUTES.projectDetail('p-5'), ago(3)),
    ntf('n-12', 'u-alemayehu', NOTIFICATION_TYPE.REVIEW, 'New proposal submitted by Selam Kebede is ready for review.', ROUTES.reviewProposal('pr-5'), ago(2)),
    ntf('n-13', 'u-alemayehu', NOTIFICATION_TYPE.REVIEW, 'Yohannes Gebre submitted a progress report for review.', ROUTES.progressReviews, ago(16)),
    ntf('n-14', 'u-meron', NOTIFICATION_TYPE.ASSIGNMENT, 'Dawit Mulugeta submitted the final project. An examiner has been assigned.', ROUTES.projectDetail('p-3'), ago(5), true),
    ntf('n-15', 'u-samuel', NOTIFICATION_TYPE.EVALUATION, 'You were assigned to evaluate "Smart Campus Attendance Tracking Using QR Codes and Geofencing".', ROUTES.evaluateProject('p-3'), ago(5)),
    ntf('n-16', 'u-rahel', NOTIFICATION_TYPE.REVIEW, 'New title submission from Saymen Wendwosen is awaiting review.', ROUTES.titleReviews, ago(2)),
    ntf('n-17', 'u-rahel', NOTIFICATION_TYPE.ASSIGNMENT, "Marta Alemu's approved project needs a advisor.", ROUTES.advisorAssignment, ago(3)),
    ntf('n-18', 'u-rahel', NOTIFICATION_TYPE.DEADLINE, 'A progress report for "Web-Based University Research Project Management..." is overdue.', ROUTES.dashboardAdmin, ago(0, 5)),
    ntf('n-19', 'u-kidus', NOTIFICATION_TYPE.SYSTEM, 'Nightly backup completed successfully.', ROUTES.systemSettings, ago(0, 8)),
    ntf('n-20', 'u-kidus', NOTIFICATION_TYPE.SYSTEM, 'Eight audit entries were recorded in the last 24 hours.', ROUTES.auditLogs, ago(1), true),
  ];

  /* ---------------------------------------------------------------- */
  /* Messages: Senior I group chat between the group and its advisor */
  /* ---------------------------------------------------------------- */
  const msg = (id, fromId, body, createdAt) => ({
    id, projectId: 'p-1', channel: ROLES.ADVISOR, fromId, body, attachment: null, createdAt, readBy: [],
  });

  const messages = [
    msg('m-1', 'u-yohannes', 'Good morning Doctor. Could we meet this week to go over the system design diagrams?', ago(8, 3)),
    msg('m-2', 'u-alemayehu', 'Good morning Yohannes. Yes, Thursday at 10:00 in my office works for me.', ago(8, 1)),
    msg('m-3', 'u-yohannes', 'Perfect, we will bring the ER diagram and the UI prototypes.', ago(8)),
    msg('m-4', 'u-alemayehu', 'Great meeting. Please keep the data dictionary aligned with the ER diagram in your next report.', ago(5)),
    msg('m-5', 'u-yohannes', 'Understood, we updated the dictionary and will attach it to the next progress report.', ago(4, 6)),
    msg('m-6', 'u-alemayehu', 'Thanks. Your next progress report is overdue, so please submit it before our next meeting.', ago(1)),
  ];

  const meetings = [
    { id: 'mtg-1', projectId: 'p-1', userId: 'u-yohannes', date: dateOnly(ago(8)), topic: 'System design review', attendance: 'Attended', notes: 'Reviewed the ER diagram and agreed on the next implementation milestone.', createdAt: ago(8) },
    { id: 'mtg-2', projectId: 'p-1', userId: 'u-esrael', date: dateOnly(ago(8)), topic: 'System design review', attendance: 'Attended', notes: 'Presented the revised data dictionary.', createdAt: ago(8) },
  ];

  /* ---------------------------------------------------------------- */
  /* Audit log (TABLE 10), newest first                                 */
  /* ---------------------------------------------------------------- */
  const log = (id, userId, entityType, entityId, action, detail, timestamp, oldValue = null, newValue = null) => ({
    id, userId, entityType, entityId, action, detail, timestamp, oldValue, newValue,
  });

  const auditLogs = [
    log('a-1', 'u-yohannes', ENTITY_TYPE.SESSION, 'u-yohannes', AUDIT_ACTION.LOGIN, 'Signed in', ago(0, 2)),
    log('a-2', 'u-samuel', ENTITY_TYPE.EVALUATION, 'ev-1', AUDIT_ACTION.EVALUATE, 'Submitted examiner assessment for project p-2', ago(10)),
    log('a-3', 'u-yohannes', ENTITY_TYPE.DOCUMENT, 'd-6', AUDIT_ACTION.UPLOAD, 'Uploaded Progress_Report_3_Draft.docx', ago(16)),
    log('a-4', 'u-alemayehu', ENTITY_TYPE.PROPOSAL, 'pr-2', AUDIT_ACTION.APPROVE, 'Approved proposal v2', ago(52), PROPOSAL_STATUS.SUBMITTED, PROPOSAL_STATUS.APPROVED),
    log('a-5', 'u-yohannes', ENTITY_TYPE.PROPOSAL, 'pr-2', AUDIT_ACTION.SUBMIT, 'Submitted proposal v2', ago(55)),
    log('a-6', 'u-rahel', ENTITY_TYPE.PROJECT, 'p-1', AUDIT_ACTION.ASSIGN, 'Assigned Dr. Alemayehu Tesfaye as advisor', ago(72), null, 'u-alemayehu'),
    log('a-7', 'u-rahel', ENTITY_TYPE.TITLE, 't-1', AUDIT_ACTION.APPROVE, 'Approved title and created project p-1', ago(75), TITLE_STATUS.PENDING, TITLE_STATUS.APPROVED),
    log('a-8', 'u-yohannes', ENTITY_TYPE.TITLE, 't-1', AUDIT_ACTION.CREATE, 'Submitted project title', ago(78), null, TITLE_STATUS.PENDING),
  ];

  const departmentReports = [
    {
      id: 'dr-1',
      senderId: 'u-alemayehu',
      senderRole: ROLES.ADVISOR,
      subject: 'Defense schedule for Senior I groups',
      category: 'schedule_defense',
      priority: 'normal',
      projectId: 'p-1',
      message: 'Please confirm the defense date and room for the Senior I groups so students can prepare their presentations.',
      status: 'in_progress',
      replies: [
        {
          id: 'drr-1',
          reportId: 'dr-1',
          authorId: 'u-rahel',
          body: 'Thank you Doctor. The schedule will be published this week; I will update this report once rooms are assigned.',
          createdAt: ago(2),
        },
      ],
      createdAt: ago(3),
      updatedAt: ago(2),
      resolvedAt: null,
    },
  ];

  return {
    users,
    titles,
    projects,
    proposals,
    documents,
    progressReports,
    feedback,
    evaluations,
    publishedResults,
    notifications,
    messages,
    historicalProjects: [],
    departmentReports,
    pinnedChats: [],
    hiddenChats: [],
    meetings,
    auditLogs,
    settings: {
      ...DEFAULT_SETTINGS,
      departments: [...DEFAULT_DEPARTMENTS],
      gradingWeights: { advisor: 50, examiner: 50 },
      allowedFileTypes: [...DEFAULT_SETTINGS.allowedFileTypes],
    },
  };
}
