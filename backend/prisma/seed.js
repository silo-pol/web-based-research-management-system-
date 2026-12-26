/**
 * ResearchHub Database Seed Script
 * Seeds the database with the same data as the existing frontend mockData.js
 * Run with: node prisma/seed.js
 */

require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'Demo@1234';
const SALT_ROUNDS = 10;

const now = Date.now();
const ago = (days, hours = 0) => new Date(now - days * 24 * 60 * 60 * 1000 - hours * 60 * 60 * 1000);
const fromNow = (days) => new Date(now + days * 24 * 60 * 60 * 1000);
const dateOnly = (d) => d.toISOString().slice(0, 10);
const MB = 1024 * 1024;

async function main() {
  console.log('🌱 Starting ResearchHub database seed...');

  // Hash the demo password once
  const hashedPassword = await bcrypt.hash(DEMO_PASSWORD, SALT_ROUNDS);
  console.log('✓ Password hashed');

  // ── Clean existing data ──────────────────────────────────────────
  console.log('🧹 Cleaning existing data...');
  // Sequential deletes to respect FK constraints
  await prisma.plagiarismMatch.deleteMany();
  await prisma.plagiarismReport.deleteMany();
  await prisma.aiMessage.deleteMany();
  await prisma.aiConversation.deleteMany();
  await prisma.titleCheck.deleteMany();
  await prisma.videoRoomParticipant.deleteMany();
  await prisma.videoRoom.deleteMany();
  await prisma.departmentReportReply.deleteMany();
  await prisma.departmentReport.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.message.deleteMany();
  await prisma.meetingAttendance.deleteMany();
  await prisma.feedback.deleteMany();
  await prisma.publishedResult.deleteMany();
  await prisma.evaluation.deleteMany();
  await prisma.progressReport.deleteMany();
  await prisma.proposal.deleteMany();
  await prisma.document.deleteMany();
  await prisma.title.deleteMany();
  await prisma.project.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.user.deleteMany();
  await prisma.department.deleteMany();
  await prisma.systemSettings.deleteMany();
  console.log('✓ Database cleaned');

  // ── Departments ──────────────────────────────────────────────────
  const depts = ['Computer Science', 'Information Systems', 'Information Technology', 'Software Engineering'];
  for (const name of depts) {
    await prisma.department.create({ data: { name } });
  }
  console.log('✓ Departments seeded');

  // ── System settings ───────────────────────────────────────────────
  await prisma.systemSettings.create({
    data: {
      id: 'singleton',
      smtpHost: 'smtp.smu.edu.et',
      smtpPort: 587,
      smtpSecure: true,
    },
  });
  console.log('✓ System settings seeded');

  // ── Users ─────────────────────────────────────────────────────────
  await prisma.user.create({ data: { id: 'u-yohannes', name: 'Yohannes Gebre', email: 'yohannes.gebre@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Computer Science', idNumber: 'RCD/0571/2015', phone: '+251 91 100 0101', avatarColor: '#1d4ed8', lastLogin: ago(0, 2), createdAt: ago(200) } });
  await prisma.user.create({ data: { id: 'u-esrael', name: 'Esrael Bekele', email: 'esrael.bekele@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Computer Science', idNumber: 'RCD/0207/2015', phone: '+251 91 100 0102', avatarColor: '#0d9488', lastLogin: ago(1, 4), createdAt: ago(200) } });
  await prisma.user.create({ data: { id: 'u-saymen', name: 'Saymen Wendwosen', email: 'saymen.wendwosen@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Computer Science', idNumber: 'RCD/0539/2015', phone: '+251 91 100 0103', avatarColor: '#7c3aed', lastLogin: ago(0, 6), createdAt: ago(200) } });
  await prisma.user.create({ data: { id: 'u-michael', name: 'Michael Biruk', email: 'michael.biruk@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Computer Science', idNumber: 'RCD/0565/2015', phone: '+251 91 100 0104', avatarColor: '#db2777', lastLogin: ago(2), createdAt: ago(200) } });
  await prisma.user.create({ data: { id: 'u-hana', name: 'Hana Tadesse', email: 'hana.tadesse@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Information Systems', idNumber: 'RCD/0312/2015', phone: '+251 91 100 0105', avatarColor: '#d97706', lastLogin: ago(9), createdAt: ago(210) } });
  await prisma.user.create({ data: { id: 'u-dawit', name: 'Dawit Mulugeta', email: 'dawit.mulugeta@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Software Engineering', idNumber: 'RCD/0123/2015', phone: '+251 91 100 0106', avatarColor: '#0369a1', lastLogin: ago(5), createdAt: ago(210) } });
  await prisma.user.create({ data: { id: 'u-selam', name: 'Selam Kebede', email: 'selam.kebede@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Computer Science', idNumber: 'RCD/0418/2015', phone: '+251 91 100 0107', avatarColor: '#15803d', lastLogin: ago(1), createdAt: ago(190) } });
  await prisma.user.create({ data: { id: 'u-marta', name: 'Marta Alemu', email: 'marta.alemu@student.smu.edu.et', password: hashedPassword, role: 'student', department: 'Information Technology', idNumber: 'RCD/0456/2015', phone: '+251 91 100 0108', avatarColor: '#64748b', lastLogin: ago(3), createdAt: ago(190) } });
  await prisma.user.create({ data: { id: 'u-alemayehu', name: 'Dr. Alemayehu Tesfaye', email: 'alemayehu.tesfaye@smu.edu.et', password: hashedPassword, role: 'advisor', department: 'Computer Science', idNumber: 'SUP/0012', phone: '+251 91 200 0201', avatarColor: '#1d4ed8', expertise: ['Web Engineering', 'Databases', 'Software Architecture'], capacity: 5, lastLogin: ago(0, 1), createdAt: ago(400) } });
  await prisma.user.create({ data: { id: 'u-meron', name: 'Dr. Meron Haile', email: 'meron.haile@smu.edu.et', password: hashedPassword, role: 'advisor', department: 'Information Systems', idNumber: 'SUP/0027', phone: '+251 91 200 0202', avatarColor: '#0d9488', expertise: ['Machine Learning', 'Natural Language Processing', 'Data Analytics'], capacity: 4, lastLogin: ago(1), createdAt: ago(400) } });
  await prisma.user.create({ data: { id: 'u-biniam', name: 'Mr. Biniam Girma', email: 'biniam.girma@smu.edu.et', password: hashedPassword, role: 'advisor', department: 'Software Engineering', idNumber: 'SUP/0034', phone: '+251 91 200 0203', avatarColor: '#7c3aed', expertise: ['Mobile Development', 'Cloud Computing', 'Cybersecurity'], capacity: 5, lastLogin: ago(3), createdAt: ago(380) } });
  await prisma.user.create({ data: { id: 'u-samuel', name: 'Dr. Samuel Wolde', email: 'samuel.wolde@smu.edu.et', password: hashedPassword, role: 'examiner', department: 'Computer Science', idNumber: 'EXM/0005', phone: '+251 91 300 0301', avatarColor: '#d97706', lastLogin: ago(2), createdAt: ago(420) } });
  await prisma.user.create({ data: { id: 'u-rahel', name: 'Dr. Rahel Mekonnen', email: 'rahel.mekonnen@smu.edu.et', password: hashedPassword, role: 'admin', department: 'Computer Science', idNumber: 'ADM/0001', phone: '+251 91 400 0401', avatarColor: '#db2777', lastLogin: ago(0, 4), createdAt: ago(500) } });
  await prisma.user.create({ data: { id: 'u-kidus', name: 'Kidus Abera', email: 'kidus.abera@smu.edu.et', password: hashedPassword, role: 'sysadmin', department: 'Information Technology', idNumber: 'SYS/0001', phone: '+251 91 500 0501', avatarColor: '#334155', lastLogin: ago(0, 8), createdAt: ago(600) } });
  console.log('✓ 14 users seeded');

  // ── Projects first (no titleId yet — will update after titles created) ──────
  // Senior I
  await prisma.project.create({ data: { id: 'p-1', seniorProjectId: 'sp-1', phase: 'Senior_I', title: 'Web-Based University Research Project Management, Tracking and Approval System', description: "A centralized web platform that digitizes title submission, supervisor review, progress tracking, evaluation and reporting for senior projects at St. Mary's University.", status: 'In_Progress', department: 'Computer Science', ownerId: 'u-yohannes', memberIds: ['u-esrael'], leadId: 'u-yohannes', advisorId: 'u-alemayehu', examinerId: null, advisorHistory: [{ advisorId: 'u-alemayehu', assignedBy: 'u-rahel', assignedAt: ago(72).toISOString() }], approvedDate: ago(75), startDate: dateOnly(ago(70)), endDate: dateOnly(fromNow(42)), progress: 60, nextReportDue: ago(2), createdAt: ago(75), updatedAt: ago(1) } });
  await prisma.project.create({ data: { id: 'p-2', seniorProjectId: 'sp-2', phase: 'Senior_I', title: 'Amharic Sentiment Analysis for Social Media Using Deep Learning', description: 'A deep learning model that classifies the sentiment of Amharic social media posts.', status: 'Completed', department: 'Information Systems', ownerId: 'u-hana', memberIds: [], leadId: 'u-hana', advisorId: 'u-meron', examinerId: 'u-samuel', advisorHistory: [{ advisorId: 'u-meron', assignedBy: 'u-rahel', assignedAt: ago(148).toISOString() }], approvedDate: ago(150), startDate: dateOnly(ago(145)), endDate: dateOnly(ago(15)), completionDate: ago(10), finalScore: 88, progress: 100, createdAt: ago(150), updatedAt: ago(10) } });
  await prisma.project.create({ data: { id: 'p-3', seniorProjectId: 'sp-3', phase: 'Senior_I', title: 'Smart Campus Attendance Tracking Using QR Codes and Geofencing', description: 'A mobile and web attendance system that validates student presence with rotating QR codes and campus geofencing.', status: 'Final_Submitted', department: 'Software Engineering', ownerId: 'u-dawit', memberIds: [], leadId: 'u-dawit', advisorId: 'u-meron', examinerId: 'u-samuel', advisorHistory: [{ advisorId: 'u-meron', assignedBy: 'u-rahel', assignedAt: ago(118).toISOString() }], approvedDate: ago(120), startDate: dateOnly(ago(115)), endDate: dateOnly(fromNow(5)), progress: 100, createdAt: ago(120), updatedAt: ago(5) } });
  await prisma.project.create({ data: { id: 'p-4', seniorProjectId: 'sp-4', phase: 'Senior_I', title: 'AI-Assisted Course Recommendation System for University Students', description: 'A recommender system that suggests elective courses to students based on academic history, interests and career goals.', status: 'Proposed', department: 'Computer Science', ownerId: 'u-selam', memberIds: [], leadId: 'u-selam', advisorId: 'u-alemayehu', examinerId: null, advisorHistory: [{ advisorId: 'u-alemayehu', assignedBy: 'u-rahel', assignedAt: ago(19).toISOString() }], approvedDate: ago(20), startDate: dateOnly(ago(18)), endDate: dateOnly(fromNow(94)), progress: 0, createdAt: ago(20), updatedAt: ago(2) } });
  await prisma.project.create({ data: { id: 'p-5', seniorProjectId: 'sp-5', phase: 'Senior_I', title: 'Mobile-Based Telemedicine Appointment System for Rural Clinics', description: 'A lightweight mobile application that lets rural patients book appointments and request remote consultations.', status: 'Approved', department: 'Information Technology', ownerId: 'u-marta', memberIds: [], leadId: 'u-marta', advisorId: null, examinerId: null, advisorHistory: [], approvedDate: ago(3), startDate: dateOnly(ago(3)), endDate: dateOnly(fromNow(109)), progress: 0, createdAt: ago(3), updatedAt: ago(3) } });

  // Senior II placeholders
  for (const [id, siId, titleText, descText, dept, owner, lead, sup] of [
    ['p-1', 'sp-1', 'Web-Based University Research Project Management, Tracking and Approval System', "A centralized web platform that digitizes title submission, supervisor review, progress tracking, evaluation and reporting.", 'Computer Science', 'u-yohannes', 'u-yohannes', 'u-alemayehu'],
    ['p-2', 'sp-2', 'Amharic Sentiment Analysis for Social Media Using Deep Learning', 'A deep learning model for Amharic social media sentiment.', 'Information Systems', 'u-hana', 'u-hana', 'u-meron'],
    ['p-3', 'sp-3', 'Smart Campus Attendance Tracking Using QR Codes and Geofencing', 'A QR and geofencing attendance system.', 'Software Engineering', 'u-dawit', 'u-dawit', 'u-meron'],
    ['p-4', 'sp-4', 'AI-Assisted Course Recommendation System for University Students', 'A recommender system for elective courses.', 'Computer Science', 'u-selam', 'u-selam', 'u-alemayehu'],
    ['p-5', 'sp-5', 'Mobile-Based Telemedicine Appointment System for Rural Clinics', 'A mobile telemedicine appointment system.', 'Information Technology', 'u-marta', 'u-marta', null],
  ]) {
    await prisma.project.create({
      data: {
        id: `${id}-senior-ii`, seniorProjectId: siId, phase: 'Senior_II', parentPhaseId: id,
        title: titleText, description: descText, status: 'Draft',
        department: dept, ownerId: owner, memberIds: [], leadId: lead,
        advisorId: sup, examinerId: null, advisorHistory: [], progress: 0,
      },
    });
  }
  console.log('✓ Projects (Senior I + II) seeded');

  // ── Titles (now that projects exist) ────────────────────────────
  await prisma.title.create({ data: { id: 't-1', projectId: 'p-1', submittedById: 'u-yohannes', memberIds: ['u-esrael'], title: 'Web-Based University Research Project Management, Tracking and Approval System', abstract: "A centralized web platform that digitizes title submission, supervisor review, progress tracking, evaluation and reporting for senior projects at St. Mary's University, replacing paper and email based processes.", proposal: { summary: 'A role-based web platform that manages the senior project lifecycle from title submission to final evaluation, with proposal versioning, audit logging and analytics for administrators.', objectives: '1) Online proposal submission with version history. 2) Structured supervisor review with documented feedback. 3) Supervisor assignment based on workload. 4) Progress tracking and rubric-based evaluation. 5) Administrative reporting and audit trail.', methodology: 'Agile-inspired iterative process: requirement analysis with stakeholders, UML modelling, incremental implementation per module, and unit, integration and user acceptance testing.', scope: "Students, supervisors, examiners, department administrators and system administrators. Excludes funding, publication management and native mobile applications.", timeline: 'Planning (1 week), requirements (2), design (3), development (4), testing (2), deployment (1), documentation (2).' }, status: 'Approved', submittedDate: ago(78), reviewedDate: ago(75), reviewedById: 'u-rahel', revisionNumber: 1 } });
  await prisma.title.create({ data: { id: 't-2', projectId: 'p-2', submittedById: 'u-hana', memberIds: [], title: 'Amharic Sentiment Analysis for Social Media Using Deep Learning', abstract: 'A deep learning model that classifies the sentiment of Amharic social media posts, supported by a curated labelled corpus and an evaluation against classical machine learning baselines.', proposal: { summary: 'Build and evaluate a deep learning classifier for Amharic social media sentiment.', objectives: 'Create a labelled corpus, train transformer and LSTM models, and compare them with classical baselines.', methodology: 'Data collection, annotation with inter-annotator agreement, model training and cross-validated evaluation.', scope: 'Positive, negative and neutral sentiment of Amharic posts from public platforms.', timeline: 'Fourteen weeks from corpus creation to final evaluation.' }, status: 'Approved', submittedDate: ago(152), reviewedDate: ago(150), reviewedById: 'u-rahel', revisionNumber: 1 } });
  await prisma.title.create({ data: { id: 't-3', projectId: 'p-3', submittedById: 'u-dawit', memberIds: [], title: 'Smart Campus Attendance Tracking Using QR Codes and Geofencing', abstract: 'A mobile and web attendance system that validates student presence with rotating QR codes and campus geofencing to reduce proxy attendance and manual roll-call time.', proposal: { summary: 'A QR and geofence based attendance system for lecture halls.', objectives: 'Reduce proxy attendance, automate attendance records and provide instructors with live summaries.', methodology: 'Prototype-driven development with field tests in two lecture halls.', scope: 'Mobile application for students and a web dashboard for instructors.', timeline: 'Twelve weeks including a two-week pilot.' }, status: 'Approved', submittedDate: ago(122), reviewedDate: ago(120), reviewedById: 'u-rahel', revisionNumber: 1 } });
  await prisma.title.create({ data: { id: 't-4', projectId: 'p-4', submittedById: 'u-selam', memberIds: [], title: 'AI-Assisted Course Recommendation System for University Students', abstract: 'A recommender system that suggests elective courses to students based on academic history, interests and career goals, helping advisors give faster and more consistent guidance.', proposal: { summary: 'A hybrid recommender that combines collaborative filtering with rule-based prerequisites.', objectives: 'Recommend electives that fit prerequisites, interests and graduation requirements.', methodology: 'Collect anonymized enrollment data, build and compare recommenders, and validate with academic advisors.', scope: "Undergraduate Computer Science electives at St. Mary's University.", timeline: 'Twelve weeks from data preparation to advisor validation.' }, status: 'Approved', submittedDate: ago(22), reviewedDate: ago(20), reviewedById: 'u-rahel', revisionNumber: 1 } });
  await prisma.title.create({ data: { id: 't-5', projectId: 'p-5', submittedById: 'u-marta', memberIds: [], title: 'Mobile-Based Telemedicine Appointment System for Rural Clinics', abstract: 'A lightweight mobile application that lets rural patients book appointments, receive reminders and request remote consultations with clinic staff over unreliable network connections.', proposal: { summary: 'Mobile telemedicine appointment system for rural clinics.', objectives: 'Enable patients to book appointments and receive consultations remotely.', methodology: 'Prototype development and pilot testing with rural clinic partners.', scope: 'Mobile application and clinic dashboard. Excludes payment processing.', timeline: 'Ten weeks from requirement analysis to deployment.' }, status: 'Approved', submittedDate: ago(5), reviewedDate: ago(3), reviewedById: 'u-rahel', revisionNumber: 1 } });
  await prisma.title.create({ data: { id: 't-6', submittedById: 'u-saymen', memberIds: [], title: 'Online Voting System for University Student Union Elections', abstract: 'A secure web-based voting platform for student union elections with identity verification, one-vote-per-student enforcement and transparent, auditable result tallying.', proposal: { summary: 'Secure e-voting platform for student union elections.', objectives: 'Implement identity verification, one-person-one-vote, and transparent tallying.', methodology: 'Security-first development with penetration testing.', scope: 'University student union elections only.', timeline: 'Eight weeks from design to deployment.' }, status: 'Pending', submittedDate: ago(2), revisionNumber: 1 } });
  await prisma.title.create({ data: { id: 't-7', submittedById: 'u-michael', memberIds: [], title: 'Library Book Finder Mobile Application', abstract: 'A small mobile application that shows students whether a book is available in the university library and on which shelf it can be found.', proposal: { summary: 'Mobile app for locating library books.', objectives: 'Show book availability and shelf location.', methodology: 'API integration with library management system.', scope: 'University library catalog only.', timeline: 'Six weeks.' }, status: 'Rejected', submittedDate: ago(9), reviewedDate: ago(6), reviewedById: 'u-rahel', rejectionReason: 'The scope is too narrow for a senior project. Broaden the objectives or add a research component, then resubmit.', revisionNumber: 1 } });
  console.log('✓ 7 titles seeded');

  // ── Update projects with their titleIds ──────────────────────────
  await prisma.project.update({ where: { id: 'p-1' }, data: { titleId: 't-1' } });
  await prisma.project.update({ where: { id: 'p-2' }, data: { titleId: 't-2' } });
  await prisma.project.update({ where: { id: 'p-3' }, data: { titleId: 't-3' } });
  await prisma.project.update({ where: { id: 'p-4' }, data: { titleId: 't-4' } });
  await prisma.project.update({ where: { id: 'p-5' }, data: { titleId: 't-5' } });
  console.log('✓ Projects linked to titles');

  // ── Documents first (proposals reference documentId) ──────────────
  await prisma.document.create({ data: { id: 'd-1', projectId: 'p-1', uploadedById: 'u-yohannes', name: 'Proposal_v1.pdf', documentType: 'Proposal', mimeType: 'application/pdf', fileSize: Math.round(1.8 * MB), uploadedDate: ago(66), description: 'Initial proposal submission.', path: '/uploads/p-1/d-1-proposal_v1.pdf' } });
  await prisma.document.create({ data: { id: 'd-2', projectId: 'p-1', uploadedById: 'u-yohannes', name: 'Proposal_v2.pdf', documentType: 'Proposal', mimeType: 'application/pdf', fileSize: Math.round(2.1 * MB), uploadedDate: ago(55), description: 'Revised proposal addressing supervisor feedback.', path: '/uploads/p-1/d-2-proposal_v2.pdf' } });
  await prisma.document.create({ data: { id: 'd-3', projectId: 'p-2', uploadedById: 'u-hana', name: 'Sentiment_Proposal.pdf', documentType: 'Proposal', mimeType: 'application/pdf', fileSize: Math.round(1.5 * MB), uploadedDate: ago(140), description: 'Approved proposal.', path: '/uploads/p-2/d-3-sentiment_proposal.pdf' } });
  await prisma.document.create({ data: { id: 'd-4', projectId: 'p-3', uploadedById: 'u-dawit', name: 'Attendance_Proposal.pdf', documentType: 'Proposal', mimeType: 'application/pdf', fileSize: Math.round(1.3 * MB), uploadedDate: ago(110), description: 'Approved proposal.', path: '/uploads/p-3/d-4-attendance_proposal.pdf' } });
  await prisma.document.create({ data: { id: 'd-5', projectId: 'p-4', uploadedById: 'u-selam', name: 'Course_Recommender_Proposal.docx', documentType: 'Proposal', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fileSize: Math.round(0.9 * MB), uploadedDate: ago(2), description: 'Proposal awaiting supervisor review.', path: '/uploads/p-4/d-5-course_recommender_proposal.docx' } });
  await prisma.document.create({ data: { id: 'd-6', projectId: 'p-1', uploadedById: 'u-yohannes', name: 'Progress_Report_3_Draft.docx', documentType: 'Progress Report', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', fileSize: Math.round(0.6 * MB), uploadedDate: ago(16), description: 'Draft with development screenshots.', path: '/uploads/p-1/d-6-progress_report_3_draft.docx' } });
  await prisma.document.create({ data: { id: 'd-7', projectId: 'p-2', uploadedById: 'u-hana', name: 'Final_Thesis.pdf', documentType: 'Final Thesis', mimeType: 'application/pdf', fileSize: Math.round(4.6 * MB), uploadedDate: ago(24), description: 'Final report submitted for examination.', path: '/uploads/p-2/d-7-final_thesis.pdf' } });
  await prisma.document.create({ data: { id: 'd-8', projectId: 'p-3', uploadedById: 'u-dawit', name: 'Final_Thesis.pdf', documentType: 'Final Thesis', mimeType: 'application/pdf', fileSize: Math.round(5.2 * MB), uploadedDate: ago(5), description: 'Final report submitted for examination.', path: '/uploads/p-3/d-8-final_thesis.pdf' } });
  console.log('✓ Documents seeded');

  // ── Proposals (after documents) ───────────────────────────────────
  await prisma.proposal.create({ data: { id: 'pr-1', projectId: 'p-1', version: 1, title: 'Web-Based University Research Project Management, Tracking and Approval System', summary: 'A role-based web platform that manages the senior project lifecycle from title submission to final evaluation.', objectives: 'Digitize submissions, structure supervisor review, track progress and generate administrative reports.', methodology: 'Agile iterative development with React on the frontend and a REST backend.', scope: 'Five user roles covering title, proposal, progress, evaluation and reporting workflows.', timeline: '11 weeks across planning, analysis, design, development, testing, deployment and documentation.', status: 'Revision_Required', submittedById: 'u-yohannes', submittedDate: ago(66), reviewedById: 'u-alemayehu', reviewedDate: ago(60), documentId: 'd-1' } });
  await prisma.proposal.create({ data: { id: 'pr-2', projectId: 'p-1', version: 2, title: 'Web-Based University Research Project Management, Tracking and Approval System', summary: 'A role-based web platform that manages the senior project lifecycle from title submission to final evaluation, with proposal versioning, audit logging and analytics for administrators.', objectives: '1) Online proposal submission with version history. 2) Structured supervisor review with documented feedback. 3) Supervisor assignment based on workload. 4) Progress tracking and rubric-based evaluation. 5) Administrative reporting and audit trail.', methodology: 'Agile-inspired iterative process: requirement analysis with stakeholders, UML modelling, incremental implementation per module, and unit, integration and user acceptance testing.', scope: "Students, supervisors, examiners, department administrators and system administrators. Excludes funding, publication management and native mobile applications.", timeline: 'Planning (1 week), requirements (2), design (3), development (4), testing (2), deployment (1), documentation (2).', status: 'Approved', submittedById: 'u-yohannes', submittedDate: ago(55), reviewedById: 'u-alemayehu', reviewedDate: ago(52), documentId: 'd-2' } });
  await prisma.proposal.create({ data: { id: 'pr-3', projectId: 'p-2', version: 1, title: 'Amharic Sentiment Analysis for Social Media Using Deep Learning', summary: 'Build and evaluate a deep learning classifier for Amharic social media sentiment.', objectives: 'Create a labelled corpus, train transformer and LSTM models, and compare them with classical baselines.', methodology: 'Data collection, annotation with inter-annotator agreement, model training and cross-validated evaluation.', scope: 'Positive, negative and neutral sentiment of Amharic posts from public platforms.', timeline: 'Fourteen weeks from corpus creation to final evaluation.', status: 'Approved', submittedById: 'u-hana', submittedDate: ago(140), reviewedById: 'u-meron', reviewedDate: ago(135), documentId: 'd-3' } });
  await prisma.proposal.create({ data: { id: 'pr-4', projectId: 'p-3', version: 1, title: 'Smart Campus Attendance Tracking Using QR Codes and Geofencing', summary: 'A QR and geofence based attendance system for lecture halls.', objectives: 'Reduce proxy attendance, automate attendance records and provide instructors with live summaries.', methodology: 'Prototype-driven development with field tests in two lecture halls.', scope: 'Mobile application for students and a web dashboard for instructors.', timeline: 'Twelve weeks including a two-week pilot.', status: 'Approved', submittedById: 'u-dawit', submittedDate: ago(110), reviewedById: 'u-meron', reviewedDate: ago(105), documentId: 'd-4' } });
  await prisma.proposal.create({ data: { id: 'pr-5', projectId: 'p-4', version: 1, title: 'AI-Assisted Course Recommendation System for University Students', summary: 'A hybrid recommender that combines collaborative filtering with rule-based prerequisites.', objectives: 'Recommend electives that fit prerequisites, interests and graduation requirements.', methodology: 'Collect anonymized enrollment data, build and compare recommenders, and validate with academic advisors.', scope: "Undergraduate Computer Science electives at St. Mary's University.", timeline: 'Twelve weeks from data preparation to advisor validation.', status: 'Under_Review', submittedById: 'u-selam', submittedDate: ago(2), documentId: 'd-5' } });
  console.log('✓ Proposals seeded');

  // ── Progress Reports ───────────────────────────────────────────────
  await prisma.progressReport.create({ data: { id: 'rep-1', projectId: 'p-1', proposalId: 'pr-2', milestone: 'Requirement Analysis', content: 'Completed stakeholder interviews with students, supervisors and administrators and consolidated the functional and non-functional requirements into the SRS draft.', challenges: 'Supervisors had limited availability for interviews.', nextSteps: 'Finalize use case specifications and begin system design.', submittedById: 'u-yohannes', reportDate: ago(44), status: 'Approved', late: false, reviewedById: 'u-alemayehu', reviewedDate: ago(42), reviewNote: 'Good coverage of stakeholder needs. Proceed to design.' } });
  await prisma.progressReport.create({ data: { id: 'rep-2', projectId: 'p-1', proposalId: 'pr-2', milestone: 'System Design', content: 'Produced the use case, activity, sequence and state chart diagrams, the logical ER diagram and the UI prototypes for the nine core screens.', challenges: 'Aligning the proposal status model with the lifecycle state chart took longer than planned.', nextSteps: 'Set up the project structure and start implementing the frontend modules.', submittedById: 'u-yohannes', reportDate: ago(30), status: 'Reviewed', late: false, reviewedById: 'u-alemayehu', reviewedDate: ago(28), reviewNote: 'Design is consistent. Keep the data dictionary in sync with the ER diagram.' } });
  await prisma.progressReport.create({ data: { id: 'rep-3', projectId: 'p-1', proposalId: 'pr-2', milestone: 'Development', content: 'Implemented the design system, authentication, the student and supervisor workflows and the in-memory data layer. Started the examiner and administrator dashboards.', challenges: 'Responsive tables needed a separate card layout for small screens.', nextSteps: 'Complete reporting and analytics, then begin integration testing.', submittedById: 'u-yohannes', reportDate: ago(16), status: 'Submitted', late: false, documentId: 'd-6' } });
  await prisma.progressReport.create({ data: { id: 'rep-4', projectId: 'p-3', proposalId: 'pr-4', milestone: 'Testing', content: 'Ran the two-week pilot in two lecture halls with 80 students, fixed geofence drift on older phones and documented the test results for the final report.', challenges: 'GPS accuracy varied inside concrete buildings.', nextSteps: 'Finalize the thesis document and submit for examination.', submittedById: 'u-dawit', reportDate: ago(30), status: 'Approved', late: false, reviewedById: 'u-meron', reviewedDate: ago(28), reviewNote: 'Solid pilot results. Include the geofence tuning details in the report.' } });
  console.log('✓ Progress reports seeded');

  // ── Feedback ──────────────────────────────────────────────────────
  await prisma.feedback.create({ data: { id: 'f-1', proposalId: 'pr-1', projectId: 'p-1', userId: 'u-alemayehu', parentId: null, decision: 'Revision_Required', superseded: false, createdDate: ago(60), content: 'The objectives are clear, but the methodology does not describe how testing and user acceptance will be carried out, and the scope does not state what is excluded. Please expand both sections and resubmit.' } });
  await prisma.feedback.create({ data: { id: 'f-2', proposalId: 'pr-1', projectId: 'p-1', userId: 'u-yohannes', parentId: 'f-1', decision: null, superseded: false, createdDate: ago(59), content: 'Thank you for the feedback. We will add a testing strategy and an explicit list of exclusions in version 2.' } });
  await prisma.feedback.create({ data: { id: 'f-3', proposalId: 'pr-2', projectId: 'p-1', userId: 'u-alemayehu', parentId: null, decision: 'Approved', superseded: false, createdDate: ago(52), content: 'Version 2 addresses all of the earlier concerns. The testing plan and scope exclusions are now explicit. Approved; you may begin development.' } });
  console.log('✓ Feedback seeded');

  // ── Evaluations ───────────────────────────────────────────────────
  await prisma.evaluation.create({ data: { id: 'ev-p2-supervisor', projectId: 'p-2', evaluatorId: 'u-meron', evaluatorRole: 'advisor', allocation: 50, status: 'Submitted', rubric: [{ id: 'attendance', label: 'Attendance', maxMark: 15, description: 'Attendance and participation during the project period (15%).' }, { id: 'document', label: 'Document', maxMark: 35, description: 'Quality and completeness of the project document (35%).' }], studentAssessments: { 'u-hana': { marks: { attendance: 13, document: 29 }, feedback: 'Clear research framing and thoughtful analysis.' } }, submittedAt: ago(10), comments: '' } });
  await prisma.evaluation.create({ data: { id: 'ev-p2-examiner', projectId: 'p-2', evaluatorId: 'u-samuel', evaluatorRole: 'examiner', allocation: 50, status: 'Submitted', rubric: [{ id: 'presentation', label: 'Presentation', maxMark: 15, description: 'Presentation and defence of the project (15%).' }, { id: 'document', label: 'Document', maxMark: 35, description: 'Quality and completeness of the project document (35%).' }], studentAssessments: { 'u-hana': { marks: { presentation: 14, document: 32 }, feedback: 'Strong corpus construction and a clear comparison of transformer and LSTM models.' } }, submittedAt: ago(10), comments: '' } });
  console.log('✓ Evaluations seeded');

  // ── Published Results ─────────────────────────────────────────────
  await prisma.publishedResult.create({ data: { id: 'result-p2-hana', projectId: 'p-2', studentId: 'u-hana', advisorMark: 42, examinerMark: 46, finalMark: 88, grade: 'B', advisorFeedback: 'Clear research framing and thoughtful analysis.', examinerFeedback: 'Strong corpus construction and a clear comparison of transformer and LSTM models.', overallFeedback: 'The error analysis could be deeper, but the report and defense were well organized.', publishedAt: ago(10) } });
  console.log('✓ Published results seeded');

  // ── Messages ──────────────────────────────────────────────────────
  const msgData = [
    { id: 'm-1', projectId: 'p-1', channel: 'advisor', fromId: 'u-yohannes', body: 'Good morning Doctor. Could we meet this week to go over the system design diagrams?', createdAt: ago(8, 3) },
    { id: 'm-2', projectId: 'p-1', channel: 'advisor', fromId: 'u-alemayehu', body: 'Good morning Yohannes. Yes, Thursday at 10:00 in my office works for me.', createdAt: ago(8, 1) },
    { id: 'm-3', projectId: 'p-1', channel: 'advisor', fromId: 'u-yohannes', body: 'Perfect, we will bring the ER diagram and the UI prototypes.', createdAt: ago(8) },
    { id: 'm-4', projectId: 'p-1', channel: 'advisor', fromId: 'u-alemayehu', body: 'Great meeting. Please keep the data dictionary aligned with the ER diagram in your next report.', createdAt: ago(5) },
    { id: 'm-5', projectId: 'p-1', channel: 'advisor', fromId: 'u-yohannes', body: 'Understood, we updated the dictionary and will attach it to the next progress report.', createdAt: ago(4, 6) },
    { id: 'm-6', projectId: 'p-1', channel: 'advisor', fromId: 'u-alemayehu', body: 'Thanks. Your next progress report is overdue, so please submit it before our next meeting.', createdAt: ago(1) },
  ];
  for (const m of msgData) {
    await prisma.message.create({ data: { ...m, readBy: [], type: 'text' } });
  }
  console.log('✓ Messages seeded');

  // ── Department reports ────────────────────────────────────────────
  await prisma.departmentReport.create({ data: { id: 'dr-1', senderId: 'u-alemayehu', senderRole: 'advisor', subject: 'Defense schedule for Senior I groups', category: 'schedule_defense', priority: 'normal', projectId: 'p-1', message: 'Please confirm the defense date and room for the Senior I groups so students can prepare their presentations.', status: 'in_progress', createdAt: ago(3), updatedAt: ago(2) } });
  await prisma.departmentReportReply.create({ data: { id: 'drr-1', reportId: 'dr-1', authorId: 'u-rahel', body: 'Thank you Doctor. The schedule will be published this week; I will update this report once rooms are assigned.', createdAt: ago(2) } });
  console.log('✓ Department reports seeded');

  // ── Meetings ──────────────────────────────────────────────────────
  await prisma.meetingAttendance.create({ data: { id: 'mtg-1', projectId: 'p-1', userId: 'u-yohannes', date: dateOnly(ago(8)), topic: 'System design review', attendance: 'Attended', notes: 'Reviewed the ER diagram and agreed on the next implementation milestone.', createdAt: ago(8) } });
  await prisma.meetingAttendance.create({ data: { id: 'mtg-2', projectId: 'p-1', userId: 'u-esrael', date: dateOnly(ago(8)), topic: 'System design review', attendance: 'Attended', notes: 'Presented the revised data dictionary.', createdAt: ago(8) } });
  console.log('✓ Meetings seeded');

  // ── Notifications ─────────────────────────────────────────────────
  const notifications = [
    { id: 'n-1', userId: 'u-yohannes', type: 'deadline', message: 'Your progress report was due 2 days ago. Please submit it as soon as possible.', link: '/app/progress', sentDate: ago(0, 3) },
    { id: 'n-2', userId: 'u-yohannes', type: 'message', message: 'Dr. Alemayehu Tesfaye sent you a message.', link: '/app/messages', sentDate: ago(1) },
    { id: 'n-3', userId: 'u-yohannes', type: 'approval', message: 'Proposal v2 was approved. You may begin development.', link: '/app/projects/p-1', sentDate: ago(52), isRead: true },
    { id: 'n-4', userId: 'u-yohannes', type: 'revision', message: 'A revision was requested on proposal v1.', link: '/app/projects/p-1', sentDate: ago(60), isRead: true },
    { id: 'n-5', userId: 'u-esrael', type: 'approval', message: 'Proposal v2 for your group project was approved.', link: '/app/projects/p-1', sentDate: ago(52), isRead: true },
    { id: 'n-6', userId: 'u-saymen', type: 'system', message: 'Your title "Online Voting System for University Student Union Elections" is awaiting department review.', link: '/app/dashboard-student', sentDate: ago(2) },
    { id: 'n-7', userId: 'u-michael', type: 'rejection', message: 'Your title "Library Book Finder Mobile Application" was rejected. Review the reason and resubmit.', link: '/app/submit-title', sentDate: ago(6) },
    { id: 'n-8', userId: 'u-hana', type: 'evaluation', message: 'Your Senior I project result was published: 88/100.', link: '/app/projects/p-2', sentDate: ago(10), isRead: true },
    { id: 'n-9', userId: 'u-dawit', type: 'assignment', message: 'Your final submission was received and an examiner has been assigned.', link: '/app/projects/p-3', sentDate: ago(5), isRead: true },
    { id: 'n-10', userId: 'u-selam', type: 'review', message: 'Your proposal was submitted and is awaiting supervisor review.', link: '/app/projects/p-4', sentDate: ago(2), isRead: true },
    { id: 'n-11', userId: 'u-marta', type: 'approval', message: 'Your title was approved. A supervisor will be assigned shortly.', link: '/app/projects/p-5', sentDate: ago(3) },
    { id: 'n-12', userId: 'u-alemayehu', type: 'review', message: 'New proposal submitted by Selam Kebede is ready for review.', link: '/app/review-proposal/pr-5', sentDate: ago(2) },
    { id: 'n-13', userId: 'u-alemayehu', type: 'review', message: 'Yohannes Gebre submitted a progress report for review.', link: '/app/progress-reviews', sentDate: ago(16) },
    { id: 'n-14', userId: 'u-meron', type: 'assignment', message: 'Dawit Mulugeta submitted the final project. An examiner has been assigned.', link: '/app/projects/p-3', sentDate: ago(5), isRead: true },
    { id: 'n-15', userId: 'u-samuel', type: 'evaluation', message: 'You were assigned to evaluate "Smart Campus Attendance Tracking Using QR Codes and Geofencing".', link: '/app/evaluations/p-3', sentDate: ago(5) },
    { id: 'n-16', userId: 'u-rahel', type: 'review', message: 'New title submission from Saymen Wendwosen is awaiting review.', link: '/app/title-reviews', sentDate: ago(2) },
    { id: 'n-17', userId: 'u-rahel', type: 'assignment', message: "Marta Alemu's approved project needs a supervisor.", link: '/app/supervisor-assignment', sentDate: ago(3) },
    { id: 'n-18', userId: 'u-rahel', type: 'deadline', message: 'A progress report for "Web-Based University Research Project Management..." is overdue.', link: '/app/dashboard-admin', sentDate: ago(0, 5) },
    { id: 'n-19', userId: 'u-kidus', type: 'system', message: 'Nightly backup completed successfully.', link: '/app/system-settings', sentDate: ago(0, 8) },
    { id: 'n-20', userId: 'u-kidus', type: 'system', message: 'Eight audit entries were recorded in the last 24 hours.', link: '/app/audit-logs', sentDate: ago(1), isRead: true },
  ];
  for (const n of notifications) {
    await prisma.notification.create({ data: { ...n, isRead: n.isRead ?? false } });
  }
  console.log('✓ Notifications seeded');

  // ── Audit Logs ────────────────────────────────────────────────────
  await prisma.auditLog.create({ data: { id: 'a-1', userId: 'u-yohannes', entityType: 'Session', entityId: 'u-yohannes', action: 'LOGIN', detail: 'Signed in', timestamp: ago(0, 2) } });
  await prisma.auditLog.create({ data: { id: 'a-2', userId: 'u-samuel', entityType: 'Evaluation', entityId: 'ev-1', action: 'EVALUATE', detail: 'Submitted examiner assessment for project p-2', timestamp: ago(10) } });
  await prisma.auditLog.create({ data: { id: 'a-3', userId: 'u-yohannes', entityType: 'Document', entityId: 'd-6', action: 'UPLOAD', detail: 'Uploaded Progress_Report_3_Draft.docx', timestamp: ago(16) } });
  await prisma.auditLog.create({ data: { id: 'a-4', userId: 'u-alemayehu', entityType: 'Proposal', entityId: 'pr-2', action: 'APPROVE', detail: 'Approved proposal v2', oldValue: 'Submitted', newValue: 'Approved', timestamp: ago(52) } });
  await prisma.auditLog.create({ data: { id: 'a-5', userId: 'u-yohannes', entityType: 'Proposal', entityId: 'pr-2', action: 'SUBMIT', detail: 'Submitted proposal v2', timestamp: ago(55) } });
  await prisma.auditLog.create({ data: { id: 'a-6', userId: 'u-rahel', entityType: 'Project', entityId: 'p-1', action: 'ASSIGN', detail: 'Assigned Dr. Alemayehu Tesfaye as supervisor', newValue: 'u-alemayehu', timestamp: ago(72) } });
  await prisma.auditLog.create({ data: { id: 'a-7', userId: 'u-rahel', entityType: 'Title', entityId: 't-1', action: 'APPROVE', detail: 'Approved title and created project p-1', oldValue: 'Pending', newValue: 'Approved', timestamp: ago(75) } });
  await prisma.auditLog.create({ data: { id: 'a-8', userId: 'u-yohannes', entityType: 'Title', entityId: 't-1', action: 'CREATE', detail: 'Submitted project title', newValue: 'Pending', timestamp: ago(78) } });
  console.log('✓ Audit logs seeded');

  console.log('\n✅ ResearchHub database seeded successfully!');
  console.log('\n📋 Demo accounts (all use password: Demo@1234)');
  console.log('  Student:     yohannes.gebre@student.smu.edu.et');
  console.log('  Supervisor:  alemayehu.tesfaye@smu.edu.et');
  console.log('  Examiner:    samuel.wolde@smu.edu.et');
  console.log('  Dept Admin:  rahel.mekonnen@smu.edu.et');
  console.log('  Sys Admin:   kidus.abera@smu.edu.et');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
