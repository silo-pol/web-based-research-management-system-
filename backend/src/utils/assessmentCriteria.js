/**
 * Official St. Mary's University senior project assessment criteria.
 *
 * Advisor form OF/SMU/013:  Attendance 15% + Document 35% = 50%
 * Examiner form OF/UGP/014: Presentation 15% + Document 35% = 50%
 * Combined final mark: advisor 50 + examiner 50 = 100%, with a letter grade.
 *
 * These criteria are fixed by the university forms, so the server always
 * stores this rubric for new/updated assessments regardless of what rubric
 * a client sends. Previously submitted assessments keep their stored rubric
 * and remain readable/publishable.
 */

const OFFICIAL_ASSESSMENT = {
  advisor: {
    formNumber: 'OF/SMU/013',
    formTitle: "Senior Project Evaluation Form (Advisor's)",
    allocation: 50,
    criteria: [
      {
        id: 'attendance',
        label: 'Attendance',
        maxMark: 15,
        description: 'Attendance and participation during the project period (15%).',
      },
      {
        id: 'document',
        label: 'Document',
        maxMark: 35,
        description: 'Quality and completeness of the project document (35%).',
      },
    ],
  },
  examiner: {
    formNumber: 'OF/UGP/014',
    formTitle: "Senior Project Evaluation Form (Examiner's)",
    allocation: 50,
    criteria: [
      {
        id: 'presentation',
        label: 'Presentation',
        maxMark: 15,
        description: 'Presentation and defence of the project (15%).',
      },
      {
        id: 'document',
        label: 'Document',
        maxMark: 35,
        description: 'Quality and completeness of the project document (35%).',
      },
    ],
  },
};

function officialAssessmentFor(role) {
  return OFFICIAL_ASSESSMENT[role] || null;
}

function officialRubricFor(role) {
  const official = officialAssessmentFor(role);
  return official ? official.criteria.map((criterion) => ({ ...criterion })) : [];
}

/** Conventional letter-grade scale applied to the combined mark out of 100. */
function gradeForMark(finalMark) {
  const mark = Number(finalMark);
  if (!Number.isFinite(mark)) return null;
  if (mark >= 90) return 'A';
  if (mark >= 80) return 'B';
  if (mark >= 70) return 'C';
  if (mark >= 60) return 'D';
  return 'F';
}

module.exports = {
  OFFICIAL_ASSESSMENT,
  officialAssessmentFor,
  officialRubricFor,
  gradeForMark,
};
