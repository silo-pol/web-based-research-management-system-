/**
 * Enum value mappers and entity serializers between Prisma-stored values
 * and frontend-expected shapes / strings.
 */

const titleStatusMap = {
  Pending: 'Pending',
  Approved: 'Approved',
  Revision_Required: 'Revision Required',
  Rejected: 'Rejected',
};

const reverseTitleStatusMap = {
  Pending: 'Pending',
  Approved: 'Approved',
  'Revision Required': 'Revision_Required',
  Revision_Required: 'Revision_Required',
  Rejected: 'Rejected',
};

const projectPhaseMap = {
  Senior_I: 'Senior I',
  Senior_II: 'Senior II',
};

const reverseProjectPhaseMap = {
  'Senior I': 'Senior_I',
  Senior_I: 'Senior_I',
  'Senior II': 'Senior_II',
  Senior_II: 'Senior_II',
};

const projectStatusMap = {
  Draft: 'Draft',
  Proposed: 'Proposed',
  Approved: 'Approved',
  In_Progress: 'In Progress',
  Final_Submitted: 'Final Submitted',
  Completed: 'Completed',
  Closed: 'Closed',
};

const reverseProjectStatusMap = {
  Draft: 'Draft',
  Proposed: 'Proposed',
  Approved: 'Approved',
  'In Progress': 'In_Progress',
  In_Progress: 'In_Progress',
  'Final Submitted': 'Final_Submitted',
  Final_Submitted: 'Final_Submitted',
  Completed: 'Completed',
  Closed: 'Closed',
};

const proposalStatusMap = {
  Draft: 'Draft',
  Submitted: 'Submitted',
  Under_Review: 'Under Review',
  Approved: 'Approved',
  Revision_Required: 'Revision Required',
  Rejected: 'Rejected',
};

const reverseProposalStatusMap = {
  Draft: 'Draft',
  Submitted: 'Submitted',
  'Under Review': 'Under_Review',
  Under_Review: 'Under_Review',
  Approved: 'Approved',
  'Revision Required': 'Revision_Required',
  Revision_Required: 'Revision_Required',
  Rejected: 'Rejected',
};

const progressStatusMap = {
  Submitted: 'Submitted',
  Reviewed: 'Reviewed',
  Approved: 'Approved',
  Rejected: 'Rejected',
};

const reverseProgressStatusMap = {
  Submitted: 'Submitted',
  Reviewed: 'Reviewed',
  Approved: 'Approved',
  Rejected: 'Rejected',
};

function mapTitleStatus(s) { return titleStatusMap[s] || s; }
function toPrismaTitleStatus(s) { return reverseTitleStatusMap[s] || null; }

function mapProjectPhase(s) { return projectPhaseMap[s] || s; }
function toPrismaProjectPhase(s) { return reverseProjectPhaseMap[s] || null; }

function mapProjectStatus(s) { return projectStatusMap[s] || s; }
function toPrismaProjectStatus(s) { return reverseProjectStatusMap[s] || null; }

function mapProposalStatus(s) { return proposalStatusMap[s] || s; }
function toPrismaProposalStatus(s) { return reverseProposalStatusMap[s] || null; }

function mapProgressStatus(s) { return progressStatusMap[s] || s; }
function toPrismaProgressStatus(s) { return reverseProgressStatusMap[s] || null; }

/** Ensure a value is always a proper array */
function safeArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    if (val.trim() === '') return [];
    // Handle comma-separated fallback
    return val.split(',').map(s => s.trim()).filter(Boolean);
  }
  return [];
}

/** Strip the password field from a user object */
function safeUser(user) {
  if (!user) return user;
  const { password, ...rest } = user;
  return rest;
}

function mapProject(project) {
  if (!project) return project;
  const mapped = {
    ...project,
    phase: mapProjectPhase(project.phase),
    status: mapProjectStatus(project.status),
    memberIds: safeArray(project.memberIds),
    advisorHistory: safeArray(project.advisorHistory),
  };
  if (project.owner) mapped.owner = safeUser(project.owner);
  if (project.advisor) mapped.advisor = safeUser(project.advisor);
  if (project.examiner) mapped.examiner = safeUser(project.examiner);
  return mapped;
}

function mapTitle(title) {
  if (!title) return title;
  const mapped = {
    id: title.id,
    submissionId: title.submissionId,
    optionNumber: title.optionNumber,
    projectId: title.projectId,
    submittedBy: title.submittedById,
    memberIds: safeArray(title.memberIds),
    title: title.title,
    abstract: title.abstract,
    proposal: title.proposal,
    status: mapTitleStatus(title.status),
    submittedDate: title.submittedDate,
    reviewedDate: title.reviewedDate,
    reviewedBy: title.reviewedById,
    rejectionReason: title.rejectionReason,
    adjustmentNote: title.adjustmentNote,
    revisionNumber: title.revisionNumber,
    revisionHistory: safeArray(title.revisionHistory),
    createdAt: title.createdAt,
    updatedAt: title.updatedAt,
  };
  if (title.submittedBy && typeof title.submittedBy === 'object') {
    mapped.submittedByUser = safeUser(title.submittedBy);
  }
  if (title.reviewedBy && typeof title.reviewedBy === 'object') {
    mapped.reviewedByUser = safeUser(title.reviewedBy);
  }
  if (title.titleChecks) {
    mapped.titleChecks = title.titleChecks;
  }
  if (title.project) {
    mapped.project = mapProject(title.project);
  }
  return mapped;
}

function mapProposal(proposal) {
  if (!proposal) return proposal;
  const mapped = {
    id: proposal.id,
    projectId: proposal.projectId,
    version: proposal.version,
    title: proposal.title,
    summary: proposal.summary,
    objectives: proposal.objectives,
    methodology: proposal.methodology,
    scope: proposal.scope,
    timeline: proposal.timeline,
    status: mapProposalStatus(proposal.status),
    submittedBy: proposal.submittedById,
    submittedDate: proposal.submittedDate,
    reviewedBy: proposal.reviewedById,
    reviewedDate: proposal.reviewedDate,
    documentId: proposal.documentId,
    createdAt: proposal.createdAt,
    updatedAt: proposal.updatedAt,
  };
  if (proposal.submittedBy && typeof proposal.submittedBy === 'object') {
    mapped.submittedByUser = safeUser(proposal.submittedBy);
  }
  if (proposal.reviewedBy && typeof proposal.reviewedBy === 'object') {
    mapped.reviewedByUser = safeUser(proposal.reviewedBy);
  }
  if (proposal.project) {
    mapped.project = mapProject(proposal.project);
  }
  if (proposal.document) {
    mapped.document = mapDocument(proposal.document);
  }
  if (proposal.feedback) {
    mapped.feedback = proposal.feedback.map(mapFeedback);
  }
  return mapped;
}

function mapDocument(doc) {
  if (!doc) return doc;
  const mapped = {
    id: doc.id,
    projectId: doc.projectId,
    uploadedBy: doc.uploadedById,
    name: doc.name,
    documentType: doc.documentType,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    uploadedDate: doc.uploadedDate,
    description: doc.description,
    path: doc.path,
    createdAt: doc.createdAt,
  };
  if (doc.uploadedBy && typeof doc.uploadedBy === 'object') {
    mapped.uploadedByUser = safeUser(doc.uploadedBy);
  }
  return mapped;
}

function mapProgressReport(report) {
  if (!report) return report;
  const mapped = {
    id: report.id,
    projectId: report.projectId,
    proposalId: report.proposalId,
    milestone: report.milestone,
    content: report.content,
    challenges: report.challenges,
    nextSteps: report.nextSteps,
    submittedBy: report.submittedById,
    reportDate: report.reportDate,
    status: mapProgressStatus(report.status),
    late: report.late,
    reviewedBy: report.reviewedById,
    reviewedDate: report.reviewedDate,
    reviewNote: report.reviewNote,
    documentId: report.documentId,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  };
  if (report.submittedBy && typeof report.submittedBy === 'object') {
    mapped.submittedByUser = safeUser(report.submittedBy);
  }
  if (report.reviewedBy && typeof report.reviewedBy === 'object') {
    mapped.reviewedByUser = safeUser(report.reviewedBy);
  }
  if (report.project) {
    mapped.project = mapProject(report.project);
  }
  if (report.document) {
    mapped.document = mapDocument(report.document);
  }
  return mapped;
}

function mapFeedback(fb) {
  if (!fb) return fb;
  const mapped = {
    id: fb.id,
    proposalId: fb.proposalId,
    projectId: fb.projectId,
    userId: fb.userId,
    parentId: fb.parentId,
    decision: fb.decision ? mapProposalStatus(fb.decision) : null,
    superseded: fb.superseded,
    createdDate: fb.createdDate,
    content: fb.content,
  };
  if (fb.user && typeof fb.user === 'object') {
    mapped.user = safeUser(fb.user);
  }
  if (fb.replies) {
    mapped.replies = fb.replies.map(mapFeedback);
  }
  return mapped;
}

function mapMeeting(meeting) {
  if (!meeting) return meeting;
  const mapped = {
    id: meeting.id,
    meetingId: meeting.meetingId,
    projectId: meeting.projectId,
    userId: meeting.userId,
    recordedById: meeting.recordedById,
    date: meeting.date,
    time: meeting.time,
    topic: meeting.topic,
    attendance: meeting.attendance,
    notes: meeting.notes,
    recordedAt: meeting.recordedAt,
    createdAt: meeting.createdAt,
  };
  if (meeting.user && typeof meeting.user === 'object') {
    mapped.user = safeUser(meeting.user);
  }
  if (meeting.project) {
    mapped.project = mapProject(meeting.project);
  }
  return mapped;
}

function mapMessage(msg) {
  if (!msg) return msg;
  return {
    ...msg,
    readBy: safeArray(msg.readBy),
    attachment: msg.attachment || null,
    meetingId: msg.meetingId || null,
  };
}

module.exports = {
  safeArray,
  mapTitleStatus,
  toPrismaTitleStatus,
  mapProjectPhase,
  toPrismaProjectPhase,
  mapProjectStatus,
  toPrismaProjectStatus,
  mapProposalStatus,
  toPrismaProposalStatus,
  mapProgressStatus,
  toPrismaProgressStatus,
  safeUser,
  mapProject,
  mapTitle,
  mapProposal,
  mapDocument,
  mapProgressReport,
  mapFeedback,
  mapMeeting,
  mapMessage,
};
