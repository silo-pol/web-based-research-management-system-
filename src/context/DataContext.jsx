import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createSeedData } from '@/data/mockData';
import { ASSESSMENT_STATUS, AUDIT_ACTION, DEFAULT_PROJECT_DURATION_DAYS, DOCUMENT_FILE_EXTENSIONS, ENTITY_TYPE, MAX_FILE_SIZE_BYTES, MILESTONES, NOTIFICATION_TYPE, PROJECT_PHASE, PROGRESS_STATUS, PROJECT_STATUS, PROPOSAL_STATUS, ROLE_LABELS, ROLES, TITLE_STATUS, USER_STATUS, setDepartments } from '@/data/constants';
import { browserStorageAdapter } from '@/data/storageAdapter';
import { simulateLatency } from '@/lib/async';
import { uid } from '@/lib/format';
import { isPasswordValid, isValidEmail, validateUpload } from '@/lib/validators';
import { useToast } from '@/context/ToastContext';

const DataContext = createContext(null);
const clone = (value) => structuredClone(value);
const fail = (error, code = 'VALIDATION_ERROR', field = null) => ({ ok: false, error, code, field });

export function DataProvider({ children, storageAdapter = browserStorageAdapter }) {
  const [data, setData] = useState(() => createSeedData());
  const dataRef = useRef(data);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const savedData = await storageAdapter.load();
        if (!active) return;
        if (savedData) {
          dataRef.current = savedData;
          setData(savedData);
          setDepartments(savedData.settings.departments);
        }
      } catch (error) {
        if (active) {
          toast.error(`Saved progress could not be loaded. Starting with demo data instead. ${error instanceof Error ? error.message : ''}`.trim());
        }
      } finally {
        if (active) setReady(true);
      }
    };
    void restore();
    return () => { active = false; };
  }, [storageAdapter, toast]);

  const transact = useCallback(async (mutator) => {
    if (!ready) return fail('Saved progress is still loading. Please try again.', 'DATA_LOADING');
    setLoading(true);
    try {
      await simulateLatency();
      const draft = clone(dataRef.current);
      const result = mutator(draft);
      if (result?.ok !== false) {
        try {
          await storageAdapter.save(draft);
        } catch (error) {
          return fail(`Your change was not saved. Check browser storage and try again. ${error instanceof Error ? error.message : ''}`.trim(), 'PERSISTENCE_ERROR');
        }
        dataRef.current = draft;
        setDepartments(draft.settings.departments);
        setData(draft);
      }
      return result ?? { ok: true };
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'The action could not be completed.', 'UNEXPECTED_ERROR');
    } finally {
      setLoading(false);
    }
  }, [ready, storageAdapter]);

  const notify = (draft, userId, type, message, link) => {
    if (!userId) return;
    draft.notifications.unshift({ id: uid('ntf'), userId, type, message, link, sentDate: new Date().toISOString(), isRead: false });
  };
  const audit = (draft, userId, entityType, entityId, action, detail, oldValue = null, newValue = null) => {
    draft.auditLogs.unshift({ id: uid('audit'), userId, entityType, entityId, action, detail, oldValue, newValue, timestamp: new Date().toISOString() });
  };
  const currentProposal = (draft, projectId) => draft.proposals.filter((item) => item.projectId === projectId).sort((a, b) => b.version - a.version)[0];

  const submitTitle = useCallback((payload, actorId) => transact((draft) => {
    const revision = payload.revisionTitleId
      ? draft.titles.find((title) => title.id === payload.revisionTitleId && title.status === TITLE_STATUS.REVISION_REQUIRED)
      : null;
    if (payload.revisionTitleId && (!revision || (revision.submittedBy !== actorId && !revision.memberIds?.includes(actorId)))) return fail('This title is not awaiting a revision from your group.', 'REVISION_NOT_AVAILABLE');
    const groupIds = revision
      ? [...new Set([revision.submittedBy, ...(revision.memberIds ?? [])])]
      : [...new Set([actorId, ...(payload.memberIds ?? [])])];
    if (groupIds.some((id) => !draft.users.some((user) => user.id === id && user.role === ROLES.STUDENT && user.status === USER_STATUS.ACTIVE))) return fail('Every group member must be an active student.', 'INVALID_GROUP');
    if (!revision && groupIds.length < 2) return fail('A group must include a group leader and at least one other active student.', 'MINIMUM_GROUP_SIZE');
    const options = Array.isArray(payload.options) ? payload.options : [];
    if ((!revision && options.length < 3) || (revision && options.length !== 1)) return fail(revision ? 'Submit one revised title and proposal.' : 'Submit at least three title and proposal options.', 'MINIMUM_OPTIONS');
    for (const [index, option] of options.entries()) {
      const proposal = option.proposal ?? {};
      if (!option.title?.trim() || !option.abstract?.trim() || !proposal.summary?.trim() || !proposal.objectives?.trim() || !proposal.methodology?.trim() || !proposal.scope?.trim() || !proposal.timeline?.trim()) {
        return fail(`Complete the title, abstract, and every proposal field for option ${index + 1}.`, 'INCOMPLETE_OPTION');
      }
    }
    if (draft.titles.some((title) => (title.submittedBy === actorId || title.memberIds?.includes(actorId)) && title.status === TITLE_STATUS.PENDING)) return fail('Your group already has a title and proposal packet awaiting review.', 'DUPLICATE_PENDING_TITLE');

    const submittedDate = new Date().toISOString();
    if (revision) {
      const option = options[0];
      revision.revisionHistory ??= [];
      revision.revisionHistory.push({ title: revision.title, abstract: revision.abstract, proposal: clone(revision.proposal), submittedDate: revision.submittedDate, reviewedDate: revision.reviewedDate, adjustmentNote: revision.adjustmentNote });
      revision.title = option.title.trim();
      revision.abstract = option.abstract.trim();
      revision.proposal = clone(option.proposal);
      revision.status = TITLE_STATUS.PENDING;
      revision.submittedDate = submittedDate;
      revision.reviewedDate = null;
      revision.reviewedBy = null;
      revision.rejectionReason = null;
      revision.adjustmentNote = null;
      revision.revisionNumber = (revision.revisionNumber ?? 1) + 1;
      const project = draft.projects.find((item) => item.id === revision.projectId);
      if (project) {
        project.title = revision.title;
        project.description = revision.abstract;
        project.adjustmentNote = null;
        project.updatedAt = submittedDate;
      }
      audit(draft, actorId, ENTITY_TYPE.TITLE, revision.id, AUDIT_ACTION.REVISE, `Resubmitted title and proposal revision ${revision.revisionNumber}`);
      draft.users.filter((user) => user.role === ROLES.ADMIN).forEach((user) => notify(draft, user.id, NOTIFICATION_TYPE.REVIEW, `A revised title and proposal from ${draft.users.find((item) => item.id === actorId)?.name ?? 'a student'} is awaiting review.`, '/app/title-reviews'));
      return { ok: true, data: revision };
    }

    const submissionId = uid('title-submission');
    const titles = options.map((option, index) => ({
      id: uid('title'),
      submissionId,
      optionNumber: index + 1,
      projectId: null,
      submittedBy: actorId,
      memberIds: groupIds.filter((id) => id !== actorId),
      title: option.title.trim(),
      abstract: option.abstract.trim(),
      proposal: clone(option.proposal),
      status: TITLE_STATUS.PENDING,
      submittedDate,
      reviewedDate: null,
      reviewedBy: null,
      rejectionReason: null,
      revisionNumber: 1,
    }));
    draft.titles.unshift(...titles);
    draft.users.filter((user) => user.role === ROLES.ADMIN).forEach((user) => notify(draft, user.id, NOTIFICATION_TYPE.REVIEW, `A group submitted ${titles.length} title and proposal options for review.`, '/app/title-reviews'));
    audit(draft, actorId, ENTITY_TYPE.TITLE, submissionId, AUDIT_ACTION.SUBMIT, `Submitted ${titles.length} title and proposal options`);
    return { ok: true, data: titles };
  }), [transact]);

  const reviewTitle = useCallback((titleId, decision, reviewerId, reason = '', selectedTitleId = null) => transact((draft) => {
    const title = draft.titles.find((item) => item.id === titleId);
    if (!title || title.status !== TITLE_STATUS.PENDING) return fail('This title and proposal packet is no longer awaiting review.', 'NOT_REVIEWABLE');
    if (![TITLE_STATUS.APPROVED, TITLE_STATUS.REJECTED, TITLE_STATUS.REVISION_REQUIRED].includes(decision)) return fail('Choose a valid review decision.', 'INVALID_DECISION');
    if ((decision === TITLE_STATUS.REJECTED || decision === TITLE_STATUS.REVISION_REQUIRED) && !reason.trim()) return fail('A written reason or adjustment is required.', 'COMMENT_REQUIRED', 'reason');
    const packet = title.submissionId
      ? draft.titles.filter((item) => item.submissionId === title.submissionId && item.status === TITLE_STATUS.PENDING)
      : [title];
    if (title.submissionId && !title.projectId && packet.length < 3) return fail('A new group submission must contain at least three title and proposal options.', 'MINIMUM_OPTIONS');
    const selected = decision === TITLE_STATUS.REJECTED ? null : packet.find((item) => item.id === selectedTitleId);
    if (decision !== TITLE_STATUS.REJECTED && !selected) return fail('Select one title and proposal option to approve or request adjustments for.', 'OPTION_REQUIRED');
    const proposalFields = ['summary', 'objectives', 'methodology', 'scope', 'timeline'];
    if (decision === TITLE_STATUS.APPROVED && proposalFields.some((field) => !selected.proposal?.[field]?.trim())) return fail('The selected option needs a complete proposal before it can be approved.', 'INCOMPLETE_PROPOSAL');
    const now = new Date().toISOString();
    const nowDate = new Date(now);
    const studentIds = [...new Set([title.submittedBy, ...(title.memberIds ?? [])])];
    let project = selected?.projectId ? draft.projects.find((item) => item.id === selected.projectId) : null;
    const resultStatus = decision;
    packet.forEach((item) => {
      item.status = item.id === selected?.id ? resultStatus : TITLE_STATUS.REJECTED;
      item.reviewedBy = reviewerId;
      item.reviewedDate = now;
      item.rejectionReason = item.id === selected?.id && decision === TITLE_STATUS.REJECTED ? reason.trim() : item.id !== selected?.id ? 'Another title and proposal option was selected.' : null;
      item.adjustmentNote = item.id === selected?.id && decision === TITLE_STATUS.REVISION_REQUIRED ? reason.trim() : null;
    });
    if (decision === TITLE_STATUS.REJECTED) {
      const affectedProjectIds = new Set(packet.map((item) => item.projectId).filter(Boolean));
      draft.projects.filter((item) => affectedProjectIds.has(item.id) || affectedProjectIds.has(item.parentPhaseId)).forEach((item) => {
        if (item.status === PROJECT_STATUS.DRAFT) {
          item.status = PROJECT_STATUS.CLOSED;
          item.updatedAt = now;
        }
      });
    }

    if (selected && decision !== TITLE_STATUS.REJECTED) {
      if (!project) {
        const seniorProjectId = uid('senior-project');
        project = {
          id: uid('project'), seniorProjectId, phase: PROJECT_PHASE.SENIOR_I, titleId: selected.id, title: selected.title, description: selected.abstract,
          status: decision === TITLE_STATUS.APPROVED ? PROJECT_STATUS.APPROVED : PROJECT_STATUS.DRAFT,
          department: draft.users.find((user) => user.id === selected.submittedBy)?.department ?? '',
          ownerId: selected.submittedBy, memberIds: [...selected.memberIds], leadId: selected.submittedBy,
          supervisorId: null, examinerId: null, supervisorHistory: [], approvedDate: decision === TITLE_STATUS.APPROVED ? now : null,
          startDate: decision === TITLE_STATUS.APPROVED ? now.slice(0, 10) : null,
          endDate: decision === TITLE_STATUS.APPROVED ? new Date(nowDate.getTime() + DEFAULT_PROJECT_DURATION_DAYS * 86400000).toISOString().slice(0, 10) : null,
          completionDate: null, finalScore: null, progress: 0, nextReportDue: null,
          adjustmentNote: decision === TITLE_STATUS.REVISION_REQUIRED ? reason.trim() : null,
          createdAt: now, updatedAt: now,
        };
        const seniorTwo = {
          ...clone(project), id: uid('project'), phase: PROJECT_PHASE.SENIOR_II, parentPhaseId: project.id,
          status: PROJECT_STATUS.DRAFT, approvedDate: null, startDate: null, endDate: null, completionDate: null,
          progress: 0, nextReportDue: null, createdAt: now, updatedAt: now,
        };
        selected.projectId = project.id;
        draft.projects.unshift(seniorTwo, project);
      } else {
        const phases = draft.projects.filter((item) => item.seniorProjectId === project.seniorProjectId);
        phases.forEach((phase) => {
          phase.title = selected.title;
          phase.description = selected.abstract;
          const seniorOne = phase.phase === PROJECT_PHASE.SENIOR_II
            ? draft.projects.find((item) => item.id === phase.parentPhaseId)
            : null;
          const seniorOneAssessments = draft.evaluations.filter((item) => item.projectId === seniorOne?.id && item.status === ASSESSMENT_STATUS.SUBMITTED);
          const seniorOneReadyForSeniorTwo = phase.phase !== PROJECT_PHASE.SENIOR_II || Boolean(
            seniorOne
            && seniorOne.status === PROJECT_STATUS.COMPLETED
            && seniorOne.progress === 100
            && [ROLES.SUPERVISOR, ROLES.EXAMINER].every((role) => seniorOneAssessments.some((item) => item.evaluatorRole === role))
            && studentIds.every((studentId) => draft.publishedResults?.some((result) => result.projectId === seniorOne.id && result.studentId === studentId))
          );
          const phaseApproved = decision === TITLE_STATUS.APPROVED
            && seniorOneReadyForSeniorTwo;
          phase.status = phaseApproved
            ? (phase.supervisorId ? PROJECT_STATUS.IN_PROGRESS : PROJECT_STATUS.APPROVED)
            : PROJECT_STATUS.DRAFT;
          phase.adjustmentNote = decision === TITLE_STATUS.REVISION_REQUIRED ? reason.trim() : null;
          if (decision === TITLE_STATUS.REVISION_REQUIRED) phase.adjustmentsForwardedAt = null;
          phase.approvedDate = phaseApproved ? now : null;
          phase.startDate = phaseApproved ? now.slice(0, 10) : null;
          phase.endDate = phaseApproved ? new Date(nowDate.getTime() + DEFAULT_PROJECT_DURATION_DAYS * 86400000).toISOString().slice(0, 10) : null;
          phase.updatedAt = now;
        });
      }

      const phases = draft.projects.filter((item) => item.seniorProjectId === project.seniorProjectId);
      phases.forEach((phase) => {
        const previousProposals = draft.proposals.filter((item) => item.projectId === phase.id);
        previousProposals.forEach((item) => {
          if (item.status === PROPOSAL_STATUS.REVISION_REQUIRED) item.reviewedDate = now;
        });
        const proposal = {
          id: uid('proposal'), projectId: phase.id,
          version: Math.max(0, ...previousProposals.map((item) => item.version)) + 1,
          title: selected.title, summary: String(selected.proposal?.summary ?? '').trim(), objectives: String(selected.proposal?.objectives ?? '').trim(),
          methodology: String(selected.proposal?.methodology ?? '').trim(), scope: String(selected.proposal?.scope ?? '').trim(), timeline: String(selected.proposal?.timeline ?? '').trim(),
          status: decision === TITLE_STATUS.APPROVED ? PROPOSAL_STATUS.APPROVED : PROPOSAL_STATUS.REVISION_REQUIRED,
          submittedBy: selected.submittedBy, submittedDate: now, reviewedBy: reviewerId, reviewedDate: now,
          documentId: null,
        };
        draft.proposals.unshift(proposal);
      });
    }

    const notificationType = decision === TITLE_STATUS.APPROVED ? NOTIFICATION_TYPE.APPROVAL : decision === TITLE_STATUS.REVISION_REQUIRED ? NOTIFICATION_TYPE.REVISION : NOTIFICATION_TYPE.REJECTION;
    const message = decision === TITLE_STATUS.APPROVED
      ? `Your title and proposal “${selected.title}” were approved for Senior I and Senior II.`
      : decision === TITLE_STATUS.REVISION_REQUIRED
        ? `Adjustments are required for “${selected.title}”: ${reason.trim()}`
        : `All title and proposal options were rejected: ${reason.trim()}`;
    studentIds.forEach((studentId) => notify(draft, studentId, notificationType, message, project ? `/app/projects/${project.id}` : '/app/submit-title'));
    if (project?.supervisorId && decision === TITLE_STATUS.REVISION_REQUIRED) {
      notify(draft, project.supervisorId, NOTIFICATION_TYPE.REVISION, `Title and proposal adjustments are required for “${project.title}”: ${reason.trim()}`, '/app/assigned-projects');
    }
    audit(draft, reviewerId, ENTITY_TYPE.TITLE, selected?.id ?? title.submissionId ?? title.id, decision === TITLE_STATUS.APPROVED ? AUDIT_ACTION.APPROVE : decision === TITLE_STATUS.REJECTED ? AUDIT_ACTION.REJECT : AUDIT_ACTION.REVISE, `${decision} group title and proposal packet`, TITLE_STATUS.PENDING, decision);
    return { ok: true, data: { title: selected ?? title, project } };
  }), [transact]);

  const assignSupervisor = useCallback((projectId, supervisorId, actorId) => transact((draft) => {
    const project = draft.projects.find((p) => p.id === projectId);
    const supervisor = draft.users.find((u) => u.id === supervisorId && u.role === ROLES.SUPERVISOR && u.status === USER_STATUS.ACTIVE);
    if (!project || !supervisor) return fail('Project or active supervisor not found.', 'NOT_FOUND');
    const previousId = project.supervisorId;
    project.supervisorId = supervisorId;
    if (project.status === PROJECT_STATUS.APPROVED) project.status = PROJECT_STATUS.IN_PROGRESS;
    project.supervisorHistory ??= [];
    project.supervisorHistory.push({ supervisorId, previousSupervisorId: previousId, assignedBy: actorId, assignedAt: new Date().toISOString() });
    project.updatedAt = new Date().toISOString();
    notify(draft, project.ownerId, NOTIFICATION_TYPE.ASSIGNMENT, `Supervisor ${supervisor.name} was assigned to your project.${project.adjustmentNote ? ` Required adjustments: ${project.adjustmentNote}` : ''}`, `/app/projects/${project.id}`);
    (project.memberIds ?? []).forEach((memberId) => notify(draft, memberId, NOTIFICATION_TYPE.ASSIGNMENT, `Supervisor ${supervisor.name} was assigned to your group.${project.adjustmentNote ? ` Required adjustments: ${project.adjustmentNote}` : ''}`, `/app/projects/${project.id}`));
    notify(draft, supervisorId, project.adjustmentNote ? NOTIFICATION_TYPE.REVISION : NOTIFICATION_TYPE.ASSIGNMENT, `You were assigned to “${project.title}”.${project.adjustmentNote ? ` Required title and proposal adjustments to communicate to the group: ${project.adjustmentNote}` : ''}`, '/app/assigned-projects');
    audit(draft, actorId, ENTITY_TYPE.PROJECT, project.id, AUDIT_ACTION.ASSIGN, `Assigned ${supervisor.name}`, previousId, supervisorId);
    return { ok: true, data: project };
  }), [transact]);

  const forwardTitleAdjustments = useCallback((projectId, supervisorId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId && item.supervisorId === supervisorId && item.adjustmentNote);
    if (!project) return fail('No title adjustments are awaiting communication for this assigned project.', 'NO_ADJUSTMENTS');
    const message = `Your title and proposal need adjustments: ${project.adjustmentNote}`;
    [...new Set([project.ownerId, ...(project.memberIds ?? [])])].forEach((studentId) => notify(draft, studentId, NOTIFICATION_TYPE.REVISION, message, '/app/submit-title'));
    project.adjustmentsForwardedAt = new Date().toISOString();
    audit(draft, supervisorId, ENTITY_TYPE.PROJECT, project.id, AUDIT_ACTION.REVISE, 'Forwarded administrator title and proposal adjustments to the group');
    return { ok: true, data: project };
  }), [transact]);

  const updateProjectGroup = useCallback((projectId, memberIds, actorId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId);
    if (!project || (project.ownerId !== actorId && project.leadId !== actorId)) return fail('Only the group leader can manage this group.', 'FORBIDDEN');
    const validMembers = [...new Set(memberIds)].filter((id) => draft.users.some((user) => user.id === id && user.role === ROLES.STUDENT && user.status === USER_STATUS.ACTIVE && id !== project.ownerId));
    const phases = draft.projects.filter((item) => item.seniorProjectId === project.seniorProjectId);
    const previous = [...(project.memberIds ?? [])];
    phases.forEach((phase) => {
      phase.memberIds = [...validMembers];
      phase.updatedAt = new Date().toISOString();
    });
    audit(draft, actorId, ENTITY_TYPE.PROJECT, project.seniorProjectId ?? project.id, AUDIT_ACTION.UPDATE, 'Updated group members across Senior I and Senior II', previous, validMembers);
    return { ok: true, data: project };
  }), [transact]);

  const assignExaminer = useCallback((projectId, examinerId, actorId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId);
    const examiner = draft.users.find((user) => user.id === examinerId && user.role === ROLES.EXAMINER && user.status === USER_STATUS.ACTIVE);
    if (!project || !examiner) return fail('Project or active examiner not found.', 'NOT_FOUND');
    const previousId = project.examinerId;
    project.examinerId = examinerId;
    project.updatedAt = new Date().toISOString();
    notify(draft, examinerId, NOTIFICATION_TYPE.ASSIGNMENT, `You were assigned to evaluate “${project.title}”.`, `/app/evaluations/${project.id}`);
    audit(draft, actorId, ENTITY_TYPE.PROJECT, project.id, AUDIT_ACTION.ASSIGN, `Assigned ${examiner.name} as examiner`, previousId, examinerId);
    return { ok: true, data: project };
  }), [transact]);

  const submitFinalProject = useCallback((projectId, documentId, actorId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId && (item.ownerId === actorId || item.memberIds?.includes(actorId)));
    if (!project || project.status !== PROJECT_STATUS.IN_PROGRESS) return fail('Only active projects can submit a final report.', 'NOT_SUBMITTABLE');
    if (!project.examinerId) return fail('An examiner must be assigned before final submission.', 'EXAMINER_REQUIRED');
    const isGroupStudent = (studentId) => studentId === project.ownerId || project.memberIds?.includes(studentId);
    if (!draft.documents.some((document) => document.id === documentId && document.projectId === project.id && document.documentType === 'Final Thesis' && isGroupStudent(document.uploadedBy))) return fail('Upload a final report for this project before submitting.', 'DOCUMENT_REQUIRED');
    const previous = project.status;
    project.status = PROJECT_STATUS.FINAL_SUBMITTED;
    project.progress = 100;
    project.updatedAt = new Date().toISOString();
    notify(draft, project.examinerId, NOTIFICATION_TYPE.EVALUATION, `A final report for “${project.title}” is ready for evaluation.`, `/app/evaluations/${project.id}`);
    notify(draft, project.supervisorId, NOTIFICATION_TYPE.REVIEW, `The final report for “${project.title}” was submitted.`, `/app/projects/${project.id}`);
    audit(draft, actorId, ENTITY_TYPE.PROJECT, project.id, AUDIT_ACTION.SUBMIT, 'Submitted final project report', previous, project.status);
    return { ok: true, data: project };
  }), [transact]);

  const recordMeeting = useCallback((projectId, payload, actorId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId && (item.ownerId === actorId || item.memberIds?.includes(actorId) || item.supervisorId === actorId));
    if (!project) return fail('Project not found or access denied.', 'FORBIDDEN');
    if (!payload.date || !payload.attendance || !['Attended', 'Absent', 'Excused'].includes(payload.attendance)) return fail('Meeting date and attendance status are required.', 'INVALID_MEETING');
    const record = { id: uid('meeting'), projectId, userId: actorId, date: payload.date, topic: payload.topic?.trim() ?? '', attendance: payload.attendance, notes: payload.notes?.trim() ?? '', createdAt: new Date().toISOString() };
    draft.meetings ??= [];
    draft.meetings.unshift(record);
    audit(draft, actorId, ENTITY_TYPE.PROJECT, projectId, AUDIT_ACTION.CREATE, `Recorded meeting attendance: ${record.attendance}`);
    return { ok: true, data: record };
  }), [transact]);

  const sendGroupMeetingAlert = useCallback((projectId, payload, actorId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId && item.supervisorId === actorId);
    const supervisor = draft.users.find((user) => user.id === actorId && user.role === ROLES.SUPERVISOR && user.status === USER_STATUS.ACTIVE);
    const topic = payload.topic?.trim() ?? '';
    const startsAt = new Date(`${payload.date}T${payload.time}`);
    if (!project || !supervisor) return fail('Only the assigned supervisor can schedule a meeting in this project group chat.', 'FORBIDDEN');
    if (!payload.date || !payload.time || !Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now() || !topic) {
      return fail('Enter a future meeting date and time and a meeting topic.', 'INVALID_MEETING');
    }
    const studentIds = [...new Set([project.ownerId, ...(project.memberIds ?? [])])];
    if (!studentIds.length) return fail('This project has no group members to notify.', 'NO_GROUP_MEMBERS');
    draft.meetings ??= [];
    const meetingId = uid('group-meeting');
    const createdAt = new Date().toISOString();
    studentIds.forEach((studentId) => draft.meetings.unshift({
      id: uid('meeting-attendance'),
      meetingId,
      projectId,
      userId: studentId,
      recordedBy: actorId,
      date: payload.date,
      time: payload.time,
      topic,
      attendance: 'Pending',
      notes: '',
      createdAt,
    }));
    const message = {
      id: uid('message'),
      projectId,
      channel: ROLES.SUPERVISOR,
      fromId: actorId,
      body: `Meeting reminder: ${topic} — ${payload.date} at ${payload.time}.`,
      type: 'meeting_alert',
      meetingId,
      createdAt,
      readBy: [],
    };
    draft.messages.push(message);
    studentIds.forEach((studentId) => notify(draft, studentId, NOTIFICATION_TYPE.MESSAGE, `${supervisor.name} scheduled a group meeting for “${project.title}” on ${payload.date} at ${payload.time}.`, '/app/messages'));
    audit(draft, actorId, ENTITY_TYPE.PROJECT, project.id, AUDIT_ACTION.CREATE, `Scheduled group meeting: ${topic}`);
    return { ok: true, data: { meetingId, message } };
  }), [transact]);

  const saveGroupMeetingAttendance = useCallback((meetingId, attendanceByStudent, actorId) => transact((draft) => {
    const meeting = draft.meetings.find((item) => item.meetingId === meetingId);
    const project = meeting && draft.projects.find((item) => item.id === meeting.projectId && item.supervisorId === actorId);
    const supervisor = draft.users.find((user) => user.id === actorId && user.role === ROLES.SUPERVISOR && user.status === USER_STATUS.ACTIVE);
    if (!meeting || !project || !supervisor) return fail('Only the assigned supervisor can record this group meeting attendance.', 'FORBIDDEN');
    const attendanceRecords = draft.meetings.filter((item) => item.meetingId === meetingId && item.projectId === project.id);
    const validAttendance = ['Attended', 'Absent', 'Excused'];
    if (!attendanceRecords.length || attendanceRecords.some((item) => !validAttendance.includes(attendanceByStudent?.[item.userId]))) {
      return fail('Select an attendance status for every group member.', 'INVALID_ATTENDANCE');
    }
    attendanceRecords.forEach((item) => {
      item.attendance = attendanceByStudent[item.userId];
      item.recordedBy = actorId;
      item.recordedAt = new Date().toISOString();
    });
    audit(draft, actorId, ENTITY_TYPE.PROJECT, project.id, AUDIT_ACTION.UPDATE, `Recorded group attendance for ${attendanceRecords.length} student(s) at ${meeting.topic}`);
    return { ok: true, data: attendanceRecords };
  }), [transact]);

  const toggleChatPin = useCallback((projectId, channel, userId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId);
    const user = draft.users.find((item) => item.id === userId && item.status === USER_STATUS.ACTIVE);
    const assigned = project && user && user.role === channel
      && (channel === ROLES.SUPERVISOR ? project.supervisorId === userId : channel === ROLES.EXAMINER && project.examinerId === userId);
    if (!assigned) return fail('Only the assigned supervisor or examiner can pin this project chat.', 'FORBIDDEN');
    draft.pinnedChats ??= [];
    const existingIndex = draft.pinnedChats.findIndex((item) => item.userId === userId && item.projectId === projectId && item.channel === channel);
    if (existingIndex >= 0) draft.pinnedChats.splice(existingIndex, 1);
    else draft.pinnedChats.push({ userId, projectId, channel, pinnedAt: new Date().toISOString() });
    audit(draft, userId, ENTITY_TYPE.SESSION, `${projectId}:${channel}`, AUDIT_ACTION.UPDATE, `${existingIndex >= 0 ? 'Unpinned' : 'Pinned'} project group chat`);
    return { ok: true, data: existingIndex < 0 };
  }), [transact]);

  const hideGroupChat = useCallback((projectId, channel, userId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId);
    const user = draft.users.find((item) => item.id === userId && item.status === USER_STATUS.ACTIVE);
    const assigned = project && user && user.role === channel
      && (channel === ROLES.SUPERVISOR ? project.supervisorId === userId : channel === ROLES.EXAMINER && project.examinerId === userId);
    if (!assigned) return fail('Only the assigned supervisor or examiner can hide this project chat.', 'FORBIDDEN');
    draft.hiddenChats ??= [];
    const existing = draft.hiddenChats.find((item) => item.userId === userId && item.projectId === projectId && item.channel === channel);
    const hiddenAt = new Date().toISOString();
    if (existing) existing.hiddenAt = hiddenAt;
    else draft.hiddenChats.push({ userId, projectId, channel, hiddenAt });
    audit(draft, userId, ENTITY_TYPE.SESSION, `${projectId}:${channel}`, AUDIT_ACTION.DELETE, 'Hid project group chat for this advisor only');
    return { ok: true };
  }), [transact]);

  const submitProposal = useCallback((payload, actorId) => transact((draft) => {
    const project = draft.projects.find((p) => p.id === payload.projectId && (p.ownerId === actorId || p.memberIds?.includes(actorId)));
    if (!project || !project.supervisorId) return fail('An approved title and assigned supervisor are required.', 'PROPOSAL_GATE');
    if (project.phase === PROJECT_PHASE.SENIOR_II) {
      const seniorOne = draft.projects.find((item) => item.id === project.parentPhaseId);
      const students = [...new Set([project.ownerId, ...(project.memberIds ?? [])])];
      const submittedAssessments = draft.evaluations.filter((item) => item.projectId === seniorOne?.id && item.status === ASSESSMENT_STATUS.SUBMITTED);
      const bothGradesSubmitted = [ROLES.SUPERVISOR, ROLES.EXAMINER].every((role) => submittedAssessments.some((item) => item.evaluatorRole === role));
      const resultsPublishedForEveryone = Boolean(seniorOne && students.every((studentId) => (
        draft.publishedResults?.some((result) => result.projectId === seniorOne.id && result.studentId === studentId)
      )));
      if (!seniorOne || seniorOne.phase !== PROJECT_PHASE.SENIOR_I || seniorOne.status !== PROJECT_STATUS.COMPLETED
        || seniorOne.progress !== 100 || !bothGradesSubmitted || !resultsPublishedForEveryone) {
        return fail('Senior I must be 100% complete, and both supervisor and examiner grades must be submitted and published for every group member before Senior II can start.', 'SENIOR_I_COMPLETION_REQUIRED');
      }
    }
    if (![PROJECT_STATUS.DRAFT, PROJECT_STATUS.APPROVED, PROJECT_STATUS.PROPOSED, PROJECT_STATUS.IN_PROGRESS].includes(project.status)) return fail('This phase is not accepting a proposal.', 'NOT_SUBMITTABLE');
    const previous = currentProposal(draft, project.id);
    if (previous && ![PROPOSAL_STATUS.REVISION_REQUIRED, PROPOSAL_STATUS.REJECTED].includes(previous.status)) return fail('This project does not have a proposal awaiting revision.', 'PROPOSAL_EXISTS');
    const proposal = { id: uid('proposal'), projectId: project.id, version: (previous?.version ?? 0) + 1, title: payload.title.trim(), summary: payload.summary.trim(), objectives: payload.objectives.trim(), methodology: payload.methodology.trim(), scope: payload.scope.trim(), timeline: payload.timeline.trim(), status: PROPOSAL_STATUS.SUBMITTED, submittedBy: actorId, submittedDate: new Date().toISOString(), reviewedBy: null, reviewedDate: null, documentId: payload.documentId ?? null };
    draft.proposals.unshift(proposal);
    project.status = PROJECT_STATUS.PROPOSED; project.updatedAt = proposal.submittedDate;
    notify(draft, project.supervisorId, NOTIFICATION_TYPE.REVIEW, `A new proposal (v${proposal.version}) for “${project.title}” is ready for review.`, `/app/review-proposal/${proposal.id}`);
    audit(draft, actorId, ENTITY_TYPE.PROPOSAL, proposal.id, AUDIT_ACTION.SUBMIT, `Submitted proposal v${proposal.version}`);
    return { ok: true, data: proposal };
  }), [transact]);

  const reviewProposal = useCallback((proposalId, decision, comment, reviewerId) => transact((draft) => {
    if (!comment?.trim()) return fail('Feedback is required before submitting a decision.', 'COMMENT_REQUIRED', 'comment');
    const proposal = draft.proposals.find((p) => p.id === proposalId);
    const project = proposal && draft.projects.find((p) => p.id === proposal.projectId);
    if (!proposal || !project || project.supervisorId !== reviewerId || ![PROPOSAL_STATUS.SUBMITTED, PROPOSAL_STATUS.UNDER_REVIEW].includes(proposal.status)) return fail('This proposal is not available for review.', 'NOT_REVIEWABLE');
    proposal.status = decision; proposal.reviewedBy = reviewerId; proposal.reviewedDate = new Date().toISOString();
    const feedback = { id: uid('feedback'), proposalId, projectId: project.id, userId: reviewerId, parentId: null, decision, superseded: false, createdDate: proposal.reviewedDate, content: comment.trim() };
    draft.feedback.unshift(feedback);
    if (decision === PROPOSAL_STATUS.APPROVED) project.status = PROJECT_STATUS.IN_PROGRESS;
    notify(draft, project.ownerId, decision === PROPOSAL_STATUS.APPROVED ? NOTIFICATION_TYPE.APPROVAL : decision === PROPOSAL_STATUS.REJECTED ? NOTIFICATION_TYPE.REJECTION : NOTIFICATION_TYPE.REVISION, `Proposal v${proposal.version}: ${decision}. ${comment.trim()}`, `/app/projects/${project.id}`);
    audit(draft, reviewerId, ENTITY_TYPE.PROPOSAL, proposal.id, decision === PROPOSAL_STATUS.APPROVED ? AUDIT_ACTION.APPROVE : decision === PROPOSAL_STATUS.REJECTED ? AUDIT_ACTION.REJECT : AUDIT_ACTION.REVISE, `${decision} proposal v${proposal.version}`, PROPOSAL_STATUS.SUBMITTED, decision);
    return { ok: true, data: { proposal, feedback } };
  }), [transact]);

  const submitProgressReport = useCallback((payload, actorId) => transact((draft) => {
    const project = draft.projects.find((p) => p.id === payload.projectId && (p.ownerId === actorId || p.memberIds?.includes(actorId)));
    const proposal = project && currentProposal(draft, project.id);
    if (!project || !proposal || proposal.status !== PROPOSAL_STATUS.APPROVED || ![PROJECT_STATUS.APPROVED, PROJECT_STATUS.IN_PROGRESS].includes(project.status) || !project.supervisorId) return fail('An approved title and proposal and an assigned supervisor are required before submitting progress.', 'PROPOSAL_GATE');
    if (!(payload.content ?? '').trim()) return fail('Enter a progress update before submitting.', 'REQUIRED', 'content');
    const reportDate = new Date().toISOString();
    const milestone = MILESTONES.find((item) => item.label === payload.milestone);
    const report = { id: uid('report'), projectId: project.id, proposalId: proposal.id, milestone: payload.milestone, content: payload.content.trim(), challenges: (payload.challenges ?? '').trim(), nextSteps: (payload.nextSteps ?? '').trim(), submittedBy: actorId, reportDate, status: PROGRESS_STATUS.SUBMITTED, late: Boolean(project.nextReportDue && new Date(project.nextReportDue) < new Date()), reviewedBy: null, reviewedDate: null, reviewNote: null, documentId: payload.documentId ?? null };
    draft.progressReports.unshift(report);
    if (milestone) project.progress = Math.max(project.progress ?? 0, milestone.progress);
    project.nextReportDue = new Date(Date.now() + 14 * 86400000).toISOString(); project.updatedAt = reportDate;
    notify(draft, project.supervisorId, NOTIFICATION_TYPE.REVIEW, `A progress report for “${project.title}” is ready for review.`, '/app/progress-reviews');
    audit(draft, actorId, ENTITY_TYPE.PROGRESS_REPORT, report.id, AUDIT_ACTION.SUBMIT, `Submitted progress report: ${report.milestone}`);
    return { ok: true, data: report };
  }), [transact]);

  const reviewProgressReport = useCallback((reportId, decision, note, reviewerId) => transact((draft) => {
    const report = draft.progressReports.find((r) => r.id === reportId);
    const project = report && draft.projects.find((p) => p.id === report.projectId);
    if (!report || !project || project.supervisorId !== reviewerId || report.status !== PROGRESS_STATUS.SUBMITTED) return fail('This report is not available for review.', 'NOT_REVIEWABLE');
    if (!note?.trim()) return fail('Provide feedback before reviewing a progress report.', 'COMMENT_REQUIRED', 'note');
    if (![PROGRESS_STATUS.APPROVED, PROGRESS_STATUS.REVIEWED, PROGRESS_STATUS.REJECTED].includes(decision)) return fail('Choose a valid progress review decision.', 'INVALID_DECISION');
    report.status = decision; report.reviewedBy = reviewerId; report.reviewedDate = new Date().toISOString(); report.reviewNote = (note ?? '').trim();
    notify(draft, report.submittedBy, decision === PROGRESS_STATUS.APPROVED ? NOTIFICATION_TYPE.APPROVAL : NOTIFICATION_TYPE.REVISION, `Your progress report was marked ${decision}.${report.reviewNote ? ` ${report.reviewNote}` : ''}`, `/app/projects/${project.id}`);
    audit(draft, reviewerId, ENTITY_TYPE.PROGRESS_REPORT, report.id, decision === PROGRESS_STATUS.APPROVED ? AUDIT_ACTION.APPROVE : AUDIT_ACTION.UPDATE, `Marked progress report ${decision}`);
    return { ok: true, data: report };
  }), [transact]);

  const saveAssessment = useCallback((payload, evaluatorId, submit = false) => transact((draft) => {
    const evaluator = draft.users.find((user) => user.id === evaluatorId);
    const expectedRole = evaluator?.role;
    const project = draft.projects.find((item) => item.id === payload.projectId);
    const assigned = project && (
      (expectedRole === ROLES.SUPERVISOR && project.supervisorId === evaluatorId) ||
      (expectedRole === ROLES.EXAMINER && project.examinerId === evaluatorId)
    );
    if (!evaluator || evaluator.status !== USER_STATUS.ACTIVE || !assigned || ![ROLES.SUPERVISOR, ROLES.EXAMINER].includes(expectedRole) || project.status !== PROJECT_STATUS.FINAL_SUBMITTED) {
      return fail('Only the assigned supervisor or examiner can assess a submitted project phase.', 'NOT_EVALUATABLE');
    }

    const assessmentRole = expectedRole;
    const weights = draft.settings.gradingWeights ?? { supervisor: 50, examiner: 50 };
    const allocation = Number(weights[assessmentRole]);
    const rubric = Array.isArray(payload.rubric) ? payload.rubric : [];
    const students = [...new Set([project.ownerId, ...(project.memberIds ?? [])])];
    const existing = draft.evaluations.find((item) => item.projectId === project.id && item.evaluatorId === evaluatorId);
    if (existing?.status === ASSESSMENT_STATUS.SUBMITTED) return fail('Submitted assessments are locked and cannot be overwritten.', 'ASSESSMENT_LOCKED');
    if (!Number.isFinite(allocation) || allocation <= 0) return fail('The grading allocation is invalid. Ask an administrator to review grading weights.', 'INVALID_WEIGHT');
    if (!rubric.length || rubric.some((criterion) => !criterion.id || !criterion.label?.trim() || !Number.isFinite(Number(criterion.maxMark)) || Number(criterion.maxMark) <= 0)) {
      return fail('Add valid assessment criteria and maximum marks before saving.', 'INVALID_RUBRIC');
    }
    if (new Set(rubric.map((criterion) => criterion.id)).size !== rubric.length) return fail('Assessment criteria must have unique identifiers.', 'INVALID_RUBRIC');
    const rubricMaximum = Math.round(rubric.reduce((sum, criterion) => sum + Number(criterion.maxMark), 0) * 100) / 100;
    if (submit && rubricMaximum !== allocation) {
      return fail(`Your criteria must total exactly ${allocation} marks before submission.`, 'RUBRIC_TOTAL_MISMATCH');
    }

    const studentAssessments = {};
    for (const studentId of students) {
      const current = payload.studentAssessments?.[studentId] ?? {};
      const marks = {};
      for (const criterion of rubric) {
        const rawMark = current.marks?.[criterion.id];
        if (rawMark === '' || rawMark == null) {
          if (submit) return fail(`Enter a mark for every criterion for each student.`, 'INCOMPLETE_ASSESSMENT');
          marks[criterion.id] = '';
          continue;
        }
        const mark = Number(rawMark);
        if (!Number.isFinite(mark) || mark < 0 || mark > Number(criterion.maxMark)) {
          return fail(`Marks must be between 0 and ${criterion.maxMark} for "${criterion.label}".`, 'INVALID_MARK');
        }
        marks[criterion.id] = mark;
      }
      studentAssessments[studentId] = {
        marks,
        feedback: String(current.feedback ?? '').trim(),
      };
    }

    const timestamp = new Date().toISOString();
    const assessment = {
      id: existing?.id ?? uid('assessment'),
      projectId: project.id,
      evaluatorId,
      evaluatorRole: assessmentRole,
      allocation,
      status: submit ? ASSESSMENT_STATUS.SUBMITTED : ASSESSMENT_STATUS.DRAFT,
      rubric: rubric.map((criterion) => ({ ...criterion, label: criterion.label.trim(), description: String(criterion.description ?? '').trim(), maxMark: Number(criterion.maxMark) })),
      studentAssessments,
      submittedAt: submit ? timestamp : existing?.submittedAt ?? null,
      updatedAt: timestamp,
    };
    if (existing) Object.assign(existing, assessment);
    else draft.evaluations.unshift(assessment);

    audit(draft, evaluatorId, ENTITY_TYPE.EVALUATION, assessment.id, submit ? AUDIT_ACTION.EVALUATE : AUDIT_ACTION.UPDATE, `${submit ? 'Submitted' : 'Saved draft'} ${assessmentRole} assessments for ${students.length} student(s) in ${project.phase ?? PROJECT_PHASE.SENIOR_I}`);

    if (submit) {
      draft.users.filter((user) => user.role === ROLES.ADMIN && user.status === USER_STATUS.ACTIVE).forEach((admin) => {
        notify(draft, admin.id, NOTIFICATION_TYPE.EVALUATION, `${evaluator.name} submitted ${assessmentRole} grades for ${project.phase ?? PROJECT_PHASE.SENIOR_I}: “${project.title}”.`, '/app/reports');
      });
      const counterpart = draft.evaluations.find((item) => item.projectId === project.id && item.evaluatorRole !== assessmentRole && item.status === ASSESSMENT_STATUS.SUBMITTED);
      if (counterpart) {
        const supervisorAssessment = assessmentRole === ROLES.SUPERVISOR ? assessment : counterpart;
        const examinerAssessment = assessmentRole === ROLES.EXAMINER ? assessment : counterpart;
        const now = new Date().toISOString();
        const results = [];
        for (const studentId of students) {
          const calculate = (entry) => Math.round(entry.rubric.reduce((sum, criterion) => sum + Number(entry.studentAssessments[studentId]?.marks?.[criterion.id] ?? 0), 0) * 100) / 100;
          const supervisorMark = calculate(supervisorAssessment);
          const examinerMark = calculate(examinerAssessment);
          const result = {
            id: uid('result'),
            projectId: project.id,
            studentId,
            supervisorMark,
            examinerMark,
            finalMark: Math.round((supervisorMark + examinerMark) * 100) / 100,
            supervisorFeedback: supervisorAssessment.studentAssessments[studentId]?.feedback ?? '',
            examinerFeedback: examinerAssessment.studentAssessments[studentId]?.feedback ?? '',
            overallFeedback: 'This numerical result combines the independently submitted supervisor and examiner assessments.',
            publishedAt: now,
          };
          results.push(result);
        }
        draft.publishedResults = (draft.publishedResults ?? []).filter((item) => item.projectId !== project.id);
        draft.publishedResults.unshift(...results);
        project.status = PROJECT_STATUS.COMPLETED;
        project.completionDate = now;
        project.finalScore = results.find((result) => result.studentId === project.ownerId)?.finalMark ?? null;
        project.updatedAt = now;
        for (const result of results) {
          notify(draft, result.studentId, NOTIFICATION_TYPE.EVALUATION, `Both assessments are complete. Your ${project.phase ?? PROJECT_PHASE.SENIOR_I} result is published: ${result.finalMark}/100.`, `/app/projects/${project.id}`);
        }
        draft.users.filter((user) => user.role === ROLES.ADMIN && user.status === USER_STATUS.ACTIVE).forEach((admin) => {
          notify(draft, admin.id, NOTIFICATION_TYPE.EVALUATION, `Supervisor and examiner grades are complete for ${project.phase ?? PROJECT_PHASE.SENIOR_I}: “${project.title}”. Individual results are available in administrative reports.`, '/app/reports');
        });
        if (project.phase === PROJECT_PHASE.SENIOR_I) {
          const seniorTwo = draft.projects.find((item) => item.parentPhaseId === project.id && item.phase === PROJECT_PHASE.SENIOR_II);
          const allResultsPublished = students.every((studentId) => results.some((result) => result.studentId === studentId));
          if (seniorTwo?.status === PROJECT_STATUS.DRAFT && project.progress === 100 && allResultsPublished) {
            seniorTwo.status = seniorTwo.supervisorId ? PROJECT_STATUS.IN_PROGRESS : PROJECT_STATUS.APPROVED;
            seniorTwo.approvedDate = now;
            seniorTwo.startDate = now.slice(0, 10);
            seniorTwo.updatedAt = now;
          }
        }
      }
    }
    return { ok: true, data: assessment, published: submit && project.status === PROJECT_STATUS.COMPLETED };
  }), [transact]);

  const addUsers = useCallback((rows, actorId) => transact((draft) => {
    const actor = draft.users.find((user) => user.id === actorId);
    if (actor?.role !== ROLES.SYSADMIN) return fail('Only a system administrator can create accounts.', 'FORBIDDEN');
    const created = [];
    const errors = [];
    const importableRoles = [ROLES.STUDENT, ROLES.SUPERVISOR, ROLES.EXAMINER, ROLES.ADMIN];

    rows.forEach(({ rowNumber, user: payload }) => {
      const email = payload.email?.trim().toLowerCase() ?? '';
      const role = payload.role;
      const password = payload.password || 'Temp@1234';
      const capacity = payload.capacity === '' || payload.capacity == null ? null : Number(payload.capacity);
      const rowErrors = [];

      if (!payload.name?.trim()) rowErrors.push('Name is required.');
      if (!isValidEmail(email)) rowErrors.push('Enter a valid email address.');
      if (draft.users.some((item) => item.email.toLowerCase() === email)) rowErrors.push('Email already exists.');
      if (!importableRoles.includes(role)) rowErrors.push('Choose a supported role; System Administrator accounts cannot be added.');
      if (!isPasswordValid(password)) rowErrors.push('Password does not meet the required strength.');
      if (payload.idNumber && draft.users.some((item) => item.idNumber === payload.idNumber)) rowErrors.push('Institutional ID already exists.');
      if (role === ROLES.SUPERVISOR && capacity !== null && (!Number.isInteger(capacity) || capacity < 1)) rowErrors.push('Supervisor capacity must be a positive whole number.');

      if (rowErrors.length) {
        errors.push({ rowNumber, message: rowErrors.join(' ') });
        return;
      }

      const expertise = Array.isArray(payload.expertise)
        ? payload.expertise
        : (payload.expertise ?? '').split(';').map((item) => item.trim()).filter(Boolean);
      const record = {
        id: uid('user'),
        name: payload.name.trim(),
        email,
        role,
        department: payload.department?.trim() ?? '',
        idNumber: payload.idNumber?.trim() ?? '',
        phone: payload.phone?.trim() ?? '',
        status: USER_STATUS.ACTIVE,
        password,
        avatarColor: payload.avatarColor ?? '#1d4ed8',
        lastLogin: null,
        createdAt: new Date().toISOString(),
        preferences: {},
        expertise,
        capacity: role === ROLES.SUPERVISOR ? capacity : null,
      };
      draft.users.unshift(record);
      created.push(record);
      audit(draft, actorId, ENTITY_TYPE.USER, record.id, AUDIT_ACTION.CREATE, `Created ${ROLE_LABELS[role]} account for ${record.name}`);
    });

    if (!created.length) return { ...fail('No accounts were imported. Correct the listed rows and try again.', 'IMPORT_FAILED'), created, errors };
    return { ok: true, created, errors };
  }), [transact]);

  const addUser = useCallback(async (payload, actorId) => {
    const result = await addUsers([{ rowNumber: 1, user: payload }], actorId);
    return result.ok ? { ...result, data: result.created[0] } : result;
  }, [addUsers]);

  const updateUser = useCallback((userId, patch, actorId) => transact((draft) => {
    const user = draft.users.find((item) => item.id === userId);
    if (!user) return fail('User not found.', 'NOT_FOUND');
    if (patch.role && patch.role !== user.role && (patch.role === ROLES.SYSADMIN || user.role === ROLES.SYSADMIN)) return fail('The System Administrator role is reserved for the single existing account.', 'RESERVED_ROLE', 'role');
    if (Object.hasOwn(patch, 'email') && !isValidEmail(patch.email)) return fail('Enter a valid email address.', 'INVALID_EMAIL', 'email');
    if (patch.idNumber && draft.users.some((item) => item.id !== userId && item.idNumber === patch.idNumber)) return fail('This institutional ID is already in use.', 'DUPLICATE_ID', 'idNumber');
    if (patch.password && !isPasswordValid(patch.password)) return fail('The account password does not meet the required strength.', 'WEAK_PASSWORD', 'password');
    const oldValue = { name: user.name, email: user.email, role: user.role, department: user.department };
    if (patch.email && draft.users.some((item) => item.id !== userId && item.email.toLowerCase() === patch.email.trim().toLowerCase())) return fail('An account with this email already exists.', 'DUPLICATE_EMAIL', 'email');
    const updates = { ...patch };
    if (!updates.password) delete updates.password;
    Object.assign(user, updates, updates.email ? { email: updates.email.trim().toLowerCase() } : {});
    audit(draft, actorId, ENTITY_TYPE.USER, userId, AUDIT_ACTION.UPDATE, `Updated account for ${user.name}`, oldValue, updates);
    return { ok: true, data: user };
  }), [transact]);

  const setUserStatus = useCallback((userId, status, actorId) => transact((draft) => {
    const actor = draft.users.find((item) => item.id === actorId && item.role === ROLES.SYSADMIN && item.status === USER_STATUS.ACTIVE);
    if (!actor) return fail('Only an active system administrator can change account status.', 'FORBIDDEN');
    if (userId === actorId && status === USER_STATUS.INACTIVE) return fail('You cannot deactivate your own account.', 'SELF_DEACTIVATION');
    const user = draft.users.find((item) => item.id === userId);
    if (!user) return fail('User not found.', 'NOT_FOUND');
    if (user.status === USER_STATUS.DELETED) return fail('Deleted accounts cannot be reactivated.', 'ACCOUNT_DELETED');
    const previous = user.status; user.status = status;
    audit(draft, actorId, ENTITY_TYPE.USER, userId, status === USER_STATUS.ACTIVE ? AUDIT_ACTION.ACTIVATE : AUDIT_ACTION.DEACTIVATE, `${status} account for ${user.name}`, previous, status);
    return { ok: true, data: user };
  }), [transact]);

  const deleteUserAccount = useCallback((userId, actorId) => transact((draft) => {
    const actor = draft.users.find((item) => item.id === actorId && item.role === ROLES.SYSADMIN && item.status === USER_STATUS.ACTIVE);
    if (!actor) return fail('Only an active system administrator can delete user accounts.', 'FORBIDDEN');
    if (userId === actorId) return fail('You cannot delete your own account.', 'SELF_DELETION');
    const user = draft.users.find((item) => item.id === userId);
    if (!user) return fail('User account not found.', 'NOT_FOUND');
    if (user.role === ROLES.SYSADMIN) return fail('The system administrator account is protected.', 'PROTECTED_ACCOUNT');
    if (user.status === USER_STATUS.DELETED) return fail('This account has already been deleted.', 'ACCOUNT_DELETED');
    const previousStatus = user.status;
    user.status = USER_STATUS.DELETED;
    user.password = '';
    user.deletedAt = new Date().toISOString();
    user.deletedBy = actorId;
    audit(draft, actorId, ENTITY_TYPE.USER, userId, AUDIT_ACTION.DELETE, `Deleted sign-in access for ${user.name}; academic and audit records retained`, previousStatus, USER_STATUS.DELETED);
    return { ok: true, data: user };
  }), [transact]);

  const saveHistoricalProject = useCallback((payload, actorId) => transact((draft) => {
    draft.historicalProjects ??= [];
    const actor = draft.users.find((user) => user.id === actorId && user.role === ROLES.SYSADMIN && user.status === USER_STATUS.ACTIVE);
    if (!actor) return fail('Only an active system administrator can manage archived projects.', 'FORBIDDEN');
    const title = payload.title?.trim() ?? '';
    const department = payload.department?.trim() ?? '';
    const year = Number(payload.year);
    const currentYear = new Date().getFullYear();
    if (!title) return fail('Project title is required.', 'REQUIRED', 'title');
    if (!draft.settings.departments.includes(department)) return fail('Choose a department in the current department catalog.', 'INVALID_DEPARTMENT', 'department');
    if (!Number.isInteger(year) || year < 1900 || year > currentYear) return fail(`Enter a completion year from 1900 to ${currentYear}.`, 'INVALID_YEAR', 'year');
    const existing = payload.id ? draft.historicalProjects.find((item) => item.id === payload.id) : null;
    if (payload.id && !existing) return fail('Archived project not found.', 'NOT_FOUND');
    const duplicate = draft.historicalProjects.find((item) => item.id !== existing?.id
      && item.department.toLowerCase() === department.toLowerCase()
      && Number(item.year) === year
      && item.title.trim().toLowerCase() === title.toLowerCase());
    if (duplicate) return fail('This project is already listed for that department and year.', 'DUPLICATE_PROJECT');
    const record = {
      id: existing?.id ?? uid('archive-project'),
      title,
      department,
      year,
      description: payload.description?.trim() ?? '',
      finalDocumentation: payload.finalDocumentation ?? existing?.finalDocumentation ?? null,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: actorId,
    };
    if (existing) Object.assign(existing, record);
    else draft.historicalProjects.unshift(record);
    audit(draft, actorId, ENTITY_TYPE.PROJECT, record.id, existing ? AUDIT_ACTION.UPDATE : AUDIT_ACTION.CREATE, `${existing ? 'Updated' : 'Added'} archived project: ${record.title}`);
    return { ok: true, data: record };
  }), [transact]);

  const importHistoricalProjects = useCallback((rows, actorId) => transact((draft) => {
    draft.historicalProjects ??= [];
    const actor = draft.users.find((user) => user.id === actorId && user.role === ROLES.SYSADMIN && user.status === USER_STATUS.ACTIVE);
    if (!actor) return fail('Only an active system administrator can import archived projects.', 'FORBIDDEN');
    const created = [];
    const errors = [];
    const importedKeys = new Set();
    const currentYear = new Date().getFullYear();
    rows.forEach(({ rowNumber, project: payload }) => {
      const title = payload.title?.trim() ?? '';
      const department = payload.department?.trim() ?? '';
      const year = Number(payload.year);
      const key = `${department.toLowerCase()}|${year}|${title.toLowerCase()}`;
      const rowErrors = [];
      if (!title) rowErrors.push('Project title is required.');
      if (!draft.settings.departments.includes(department)) rowErrors.push(`Department "${department || 'blank'}" is not in the current department catalog.`);
      if (!Number.isInteger(year) || year < 1900 || year > currentYear) rowErrors.push(`Year must be from 1900 to ${currentYear}.`);
      if (importedKeys.has(key) || draft.historicalProjects.some((item) => item.department.toLowerCase() === department.toLowerCase() && Number(item.year) === year && item.title.trim().toLowerCase() === title.toLowerCase())) {
        rowErrors.push('This project is already listed for that department and year.');
      }
      if (rowErrors.length) {
        errors.push({ rowNumber, message: rowErrors.join(' ') });
        return;
      }
      importedKeys.add(key);
      const record = {
        id: uid('archive-project'),
        title,
        department,
        year,
        description: payload.description?.trim() ?? '',
        finalDocumentation: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        updatedBy: actorId,
      };
      draft.historicalProjects.unshift(record);
      created.push(record);
      audit(draft, actorId, ENTITY_TYPE.PROJECT, record.id, AUDIT_ACTION.CREATE, `Imported archived project: ${record.title}`);
    });
    if (!created.length) return { ...fail('No archived projects were imported. Correct the listed rows and try again.', 'IMPORT_FAILED'), created, errors };
    return { ok: true, created, errors };
  }), [transact]);

  const addDocument = useCallback((payload, actorId) => transact((draft) => {
    const fileError = validateUpload(payload.file, DOCUMENT_FILE_EXTENSIONS, MAX_FILE_SIZE_BYTES);
    if (fileError) return fail(fileError, 'INVALID_FILE', 'file');
    const project = draft.projects.find((p) => p.id === payload.projectId && (p.ownerId === actorId || p.memberIds?.includes(actorId) || p.supervisorId === actorId));
    if (!project) return fail('Project not found or access denied.', 'FORBIDDEN');
    const file = payload.file;
    const document = { id: uid('document'), projectId: project.id, uploadedBy: actorId, name: file.name, documentType: payload.documentType ?? 'Proposal', mimeType: file.type, fileSize: file.size, uploadedDate: new Date().toISOString(), description: payload.description ?? '', path: `/uploads/${project.id}/${uid('file')}-${file.name}` };
    draft.documents.unshift(document); audit(draft, actorId, ENTITY_TYPE.DOCUMENT, document.id, AUDIT_ACTION.UPLOAD, `Uploaded ${file.name}`);
    return { ok: true, data: document };
  }), [transact]);

  const deleteDocument = useCallback((documentId, actorId) => transact((draft) => {
    const document = draft.documents.find((item) => item.id === documentId);
    if (!document || document.uploadedBy !== actorId) return fail('You can only delete documents you uploaded.', 'FORBIDDEN');
    draft.documents = draft.documents.filter((item) => item.id !== documentId);
    audit(draft, actorId, ENTITY_TYPE.DOCUMENT, documentId, AUDIT_ACTION.DELETE, `Deleted ${document.name}`);
    return { ok: true, data: document };
  }), [transact]);

  const sendMessage = useCallback((projectId, channel, body, file, fromId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId);
    const sender = draft.users.find((user) => user.id === fromId && user.status === USER_STATUS.ACTIVE);
    const groupIds = project ? [...new Set([project.ownerId, ...(project.memberIds ?? [])])] : [];
    const advisorId = project && channel === ROLES.SUPERVISOR
      ? project.supervisorId
      : project && channel === ROLES.EXAMINER
        ? project.examinerId
        : null;
    const advisor = draft.users.find((user) => user.id === advisorId && user.role === channel && user.status === USER_STATUS.ACTIVE);
    const isGroupMember = sender?.role === ROLES.STUDENT && groupIds.includes(fromId);
    const isAssignedAdvisor = Boolean(advisor && advisor.id === fromId);
    const validChannel = [ROLES.SUPERVISOR, ROLES.EXAMINER].includes(channel) && Boolean(advisor);
    if (!project || !sender || !validChannel || (!isGroupMember && !isAssignedAdvisor)) {
      return fail('You are not a member of this project group chat.', 'FORBIDDEN');
    }
    if (!body?.trim() && !file) return fail('Write a message or attach a file before sending.', 'INVALID_MESSAGE');
    const fileError = file ? validateUpload(file, DOCUMENT_FILE_EXTENSIONS, MAX_FILE_SIZE_BYTES) : null;
    if (fileError) return fail(fileError, 'INVALID_FILE', 'file');

    const message = {
      id: uid('message'),
      projectId,
      channel,
      fromId,
      body: body?.trim() ?? '',
      attachment: file ? { name: file.name, mimeType: file.type, fileSize: file.size } : null,
      createdAt: new Date().toISOString(),
    };
    draft.messages.push(message);
    const recipients = [...new Set([...groupIds, advisorId].filter((id) => id && id !== fromId))];
    recipients.forEach((userId) => notify(draft, userId, NOTIFICATION_TYPE.MESSAGE, `${sender.name} sent a message in the ${channel === ROLES.SUPERVISOR ? 'supervisor' : 'examiner'} group chat for “${project.title}”.`, '/app/messages'));
    audit(draft, fromId, ENTITY_TYPE.SESSION, message.id, AUDIT_ACTION.CREATE, `Sent a message to the ${channel} group chat for project ${project.id}`);
    return { ok: true, data: message };
  }), [transact]);

  const markMessagesRead = useCallback((projectId, channel, userId) => transact((draft) => {
    const project = draft.projects.find((item) => item.id === projectId);
    const user = draft.users.find((item) => item.id === userId && item.status === USER_STATUS.ACTIVE);
    const groupIds = project ? [project.ownerId, ...(project.memberIds ?? [])] : [];
    const advisorId = channel === ROLES.SUPERVISOR ? project?.supervisorId : channel === ROLES.EXAMINER ? project?.examinerId : null;
    const advisor = draft.users.find((item) => item.id === advisorId && item.role === channel && item.status === USER_STATUS.ACTIVE);
    const isGroupMember = user?.role === ROLES.STUDENT && groupIds.includes(userId);
    if (!project || !user || !advisor || ![ROLES.SUPERVISOR, ROLES.EXAMINER].includes(channel)
      || (!isGroupMember && advisor.id !== userId)) return fail('You are not a member of this project group chat.', 'FORBIDDEN');
    draft.messages.forEach((message) => {
      if (message.projectId === projectId && message.channel === channel && message.fromId !== userId) {
        message.readBy ??= [];
        if (!message.readBy.includes(userId)) message.readBy.push(userId);
      }
    });
    return { ok: true };
  }), [transact]);

  const markNotificationRead = useCallback((id, userId) => transact((draft) => {
    const notification = draft.notifications.find((item) => item.id === id && item.userId === userId);
    if (notification) notification.isRead = true;
    return { ok: true, data: notification };
  }), [transact]);

  const markAllNotificationsRead = useCallback((userId) => transact((draft) => {
    draft.notifications.forEach((item) => { if (item.userId === userId) item.isRead = true; });
    return { ok: true };
  }), [transact]);

  const updateProfile = useCallback((userId, patch) => transact((draft) => {
    const user = draft.users.find((item) => item.id === userId);
    if (!user) return fail('User not found.', 'NOT_FOUND');
    if (Object.hasOwn(patch, 'email') && !isValidEmail(patch.email)) return fail('Enter a valid email address.', 'INVALID_EMAIL', 'email');
    if (patch.email && draft.users.some((item) => item.id !== userId && item.email.toLowerCase() === patch.email.trim().toLowerCase())) return fail('An account with this email already exists.', 'DUPLICATE_EMAIL', 'email');
    if (patch.idNumber && draft.users.some((item) => item.id !== userId && item.idNumber === patch.idNumber)) return fail('This institutional ID is already in use.', 'DUPLICATE_ID', 'idNumber');
    const previous = { name: user.name, email: user.email, phone: user.phone, department: user.department, idNumber: user.idNumber };
    Object.assign(user, patch, patch.email ? { email: patch.email.trim().toLowerCase() } : {});
    const changedPassword = Object.hasOwn(patch, 'password');
    const changedProfile = ['name', 'email', 'phone', 'department', 'idNumber', 'password'].some((key) => Object.hasOwn(patch, key));
    if (changedProfile) audit(draft, userId, ENTITY_TYPE.USER, userId, AUDIT_ACTION.UPDATE, changedPassword ? 'Changed account password' : 'Updated account profile', previous, changedPassword ? { ...patch, password: '[redacted]' } : patch);
    return { ok: true, data: user };
  }), [transact]);

  const updateSettings = useCallback((patch, actorId) => transact((draft) => {
    const actor = draft.users.find((user) => user.id === actorId && user.role === ROLES.SYSADMIN && user.status === USER_STATUS.ACTIVE);
    if (!actor) return fail('Only an active system administrator can update system settings.', 'FORBIDDEN');
    const nextSettings = { ...draft.settings, ...patch };
    if (patch.gradingWeights) {
      const supervisor = Number(patch.gradingWeights.supervisor);
      const examiner = Number(patch.gradingWeights.examiner);
      if (![supervisor, examiner].every((weight) => Number.isFinite(weight) && weight > 0) || supervisor + examiner !== 100) {
        return fail('Supervisor and examiner grading weights must be positive and total 100.', 'INVALID_GRADING_WEIGHTS');
      }
      const currentWeights = draft.settings.gradingWeights ?? { supervisor: 50, examiner: 50 };
      const weightsChanged = supervisor !== Number(currentWeights.supervisor) || examiner !== Number(currentWeights.examiner);
      const hasIncompleteAssessment = draft.evaluations.some((assessment) => assessment.status !== ASSESSMENT_STATUS.SUBMITTED
        || !draft.evaluations.some((counterpart) => counterpart.projectId === assessment.projectId && counterpart.evaluatorRole !== assessment.evaluatorRole && counterpart.status === ASSESSMENT_STATUS.SUBMITTED));
      if (weightsChanged && hasIncompleteAssessment) {
        return fail('Grading weights cannot change while a phase has an incomplete evaluator assessment.', 'GRADING_WEIGHTS_LOCKED');
      }
      nextSettings.gradingWeights = { supervisor, examiner };
    }
    if (Array.isArray(patch.departments)) {
      const normalized = Array.from(new Set(patch.departments.map((item) => String(item ?? '').trim()).filter(Boolean)));
      if (!normalized.length) return fail('Department list cannot be empty.', 'INVALID_DEPARTMENTS');
      nextSettings.departments = normalized;
      draft.users.forEach((user) => {
        if (user.department && !normalized.includes(user.department)) user.department = normalized[0];
      });
    }
    draft.settings = nextSettings;
    audit(draft, actorId, ENTITY_TYPE.SETTINGS, 'system', AUDIT_ACTION.UPDATE, 'Updated system settings');
    return { ok: true, data: draft.settings };
  }), [transact]);

  const updateDepartments = useCallback((nextDepartments, actorId) => transact((draft) => {
    const actor = draft.users.find((user) => user.id === actorId);
    if (actor?.role !== ROLES.SYSADMIN || actor.status !== USER_STATUS.ACTIVE) return fail('Only an active system administrator can manage departments.', 'FORBIDDEN');

    const normalized = Array.from(new Set((Array.isArray(nextDepartments) ? nextDepartments : [])
      .map((item) => String(item ?? '').trim())
      .filter(Boolean)));
    if (!normalized.length) return fail('At least one department must remain in the system.', 'INVALID_DEPARTMENTS');

    const removed = draft.settings.departments.filter((department) => !normalized.includes(department));
    draft.settings.departments = normalized;
    if (removed.length) {
      draft.users.forEach((user) => {
        if (removed.includes(user.department)) user.department = normalized[0];
      });
    }

    audit(draft, actorId, ENTITY_TYPE.SETTINGS, 'departments', AUDIT_ACTION.UPDATE, `Updated department list (${normalized.length} entries)`);
    return { ok: true, data: normalized };
  }), [transact]);

  const recordReportActivity = useCallback((actorId, action, detail) => transact((draft) => {
    const actor = draft.users.find((user) => user.id === actorId && user.role === ROLES.ADMIN && user.status === USER_STATUS.ACTIVE);
    if (!actor) return fail('Only an active department administrator can record report activity.', 'FORBIDDEN');
    if (![AUDIT_ACTION.CREATE, AUDIT_ACTION.EXPORT].includes(action)) return fail('Unsupported report activity.', 'INVALID_ACTION');
    const reportId = uid('report');
    audit(draft, actorId, ENTITY_TYPE.REPORT, reportId, action, detail);
    return { ok: true, data: reportId };
  }), [transact]);

  const updatePreferences = useCallback((userId, patch) => transact((draft) => {
    const user = draft.users.find((item) => item.id === userId);
    if (!user) return fail('User not found.', 'NOT_FOUND');
    user.preferences = { ...user.preferences, ...patch };
    return { ok: true, data: user.preferences };
  }), [transact]);

  const value = useMemo(() => ({
    ...data, data, loading, ready,
    submitTitle, reviewTitle, assignSupervisor, forwardTitleAdjustments, updateProjectGroup, assignExaminer,
    submitProposal, reviewProposal, submitProgressReport, reviewProgressReport,
    saveAssessment, submitFinalProject, recordMeeting, sendGroupMeetingAlert, saveGroupMeetingAttendance,
    toggleChatPin, hideGroupChat,
    addUser, addUsers, updateUser, setUserStatus, deleteUserAccount, addDocument, uploadDocument: addDocument,
    saveHistoricalProject, importHistoricalProjects,
    deleteDocument, sendMessage, markMessagesRead, markNotificationRead,
    markAllNotificationsRead, updateProfile, updateSettings, updateDepartments, updatePreferences, recordReportActivity,
  }), [data, loading, ready, submitTitle, reviewTitle, assignSupervisor, forwardTitleAdjustments, updateProjectGroup, assignExaminer, submitProposal, reviewProposal, submitProgressReport, reviewProgressReport, saveAssessment, submitFinalProject, recordMeeting, sendGroupMeetingAlert, saveGroupMeetingAttendance, toggleChatPin, hideGroupChat, addUser, addUsers, updateUser, setUserStatus, deleteUserAccount, addDocument, deleteDocument, saveHistoricalProject, importHistoricalProjects, sendMessage, markMessagesRead, markNotificationRead, markAllNotificationsRead, updateProfile, updateSettings, updateDepartments, updatePreferences, recordReportActivity]);

  return <DataContext.Provider value={value}>{ready ? children : <div role="status" className="p-6 text-sm text-muted-foreground">Loading saved progress…</div>}</DataContext.Provider>;
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within a DataProvider');
  return context;
}

export function useDataActions() {
  const { data: _data, loading: _loading, ...actions } = useData();
  return actions;
}

export { DataContext };
