import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, FileText, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { DOCUMENT_FILE_EXTENSIONS, MAX_FILE_SIZE_BYTES, PROJECT_PHASE, PROJECT_STATUS, ROUTES, ROLES, gradeForMark } from '@/data/constants';
import { formatDate, formatDateTime, formatFileSize } from '@/lib/format';
import { validateUpload } from '@/lib/validators';
import { PageHeader } from '@/components/layout/PageHeader';
import { UserCell } from '@/components/domain/UserCell';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Timeline } from '@/components/domain/Timeline';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Input } from '@/components/ui/Input';
import { PlagiarismPanel } from '@/components/ai/PlagiarismPanel';

const detailTabs = ['Overview', 'Title and Proposal', 'Documents', 'Progress', 'Feedback', 'Evaluation', 'Plagiarism', 'Meetings'];

export function ProjectDetailPage() {
  const params = useParams();
  const projectId = params.projectId ?? params['*']?.split('/').at(-1);
  const { currentUser } = useAuth();
  const { users, projects, proposals, documents, progressReports, feedback, evaluations, publishedResults, meetings, addDocument, submitFinalProject, recordMeeting, forwardTitleAdjustments } = useData();
  const toast = useToast();
  const project = projects.find((item) => item.id === projectId);
  const [tab, setTab] = useState('Overview');
  const [busy, setBusy] = useState(false);
  const [meetingForm, setMeetingForm] = useState({ date: new Date().toISOString().slice(0, 10), topic: '', attendance: 'Attended', notes: '' });
  const [uploadedFinalId, setUploadedFinalId] = useState('');
  const isParticipant = project && (project.ownerId === currentUser.id || project.memberIds?.includes(currentUser.id) || project.advisorId === currentUser.id || (currentUser.role === ROLES.EXAMINER && project.examinerId === currentUser.id) || [ROLES.ADMIN, ROLES.SYSADMIN].includes(currentUser.role));

  if (!project || !isParticipant) return <EmptyState title="Project unavailable" description="This project does not exist or your account does not have access to it." />;

  const groupLeader = users.find((user) => user.id === project.ownerId);
  const advisor = users.find((user) => user.id === project.advisorId);
  const examiner = users.find((user) => user.id === project.examinerId);
  const phaseLabel = project.phase ?? PROJECT_PHASE.SENIOR_I;
  const seniorOne = phaseLabel === PROJECT_PHASE.SENIOR_II ? projects.find((item) => item.id === project.parentPhaseId) : null;
  const projectProposals = proposals.filter((proposal) => proposal.projectId === project.id).sort((a, b) => b.version - a.version);
  const projectDocuments = documents.filter((document) => document.projectId === project.id);
  const projectReports = progressReports.filter((report) => report.projectId === project.id).sort((a, b) => b.reportDate.localeCompare(a.reportDate));
  const projectFeedback = feedback.filter((entry) => entry.projectId === project.id).sort((a, b) => a.createdDate.localeCompare(b.createdDate));
  const seniorOneProposal = seniorOne && proposals.filter((proposal) => proposal.projectId === seniorOne.id).sort((a, b) => b.version - a.version)[0];
  const seniorOneDocuments = seniorOne ? documents.filter((document) => document.projectId === seniorOne.id) : [];
  const seniorOneFeedback = seniorOne ? feedback.filter((entry) => entry.projectId === seniorOne.id) : [];
  const seniorOneResult = seniorOne && publishedResults?.find((result) => result.projectId === seniorOne.id && result.studentId === currentUser.id);
  const linkedPhase = phaseLabel === PROJECT_PHASE.SENIOR_II ? seniorOne : projects.find((item) => item.seniorProjectId === project.seniorProjectId && item.phase === PROJECT_PHASE.SENIOR_II);
  const visibleResults = (publishedResults ?? []).filter((item) => item.projectId === project.id && (
    (currentUser.role === ROLES.STUDENT && item.studentId === currentUser.id) ||
    [ROLES.ADMIN, ROLES.SYSADMIN].includes(currentUser.role)
  ));
  const studentResult = visibleResults.find((item) => item.studentId === currentUser.id);
  const assessmentStarted = project.status === PROJECT_STATUS.FINAL_SUBMITTED || evaluations.some((assessment) => assessment.projectId === project.id && assessment.status === 'Submitted');
  const projectMeetings = (meetings ?? []).filter((meeting) => meeting.projectId === project.id).sort((a, b) => b.date.localeCompare(a.date));
  const canRecordMeeting = project.ownerId === currentUser.id || project.memberIds?.includes(currentUser.id) || project.advisorId === currentUser.id;

  const submitMeeting = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await recordMeeting(project.id, meetingForm, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success('Meeting attendance recorded.');
    setMeetingForm({ ...meetingForm, topic: '', notes: '' });
  };

  const uploadFinal = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const error = validateUpload(file, DOCUMENT_FILE_EXTENSIONS, MAX_FILE_SIZE_BYTES);
    if (error) { toast.error(error); return; }
    setBusy(true);
    const result = await addDocument({ projectId: project.id, file, documentType: 'Final Thesis' }, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    setUploadedFinalId(result.data.id);
    toast.success('Final report metadata added to this project.');
  };

  const submitFinal = async () => {
    const documentId = uploadedFinalId || projectDocuments.find((document) => document.documentType === 'Final Thesis')?.id;
    if (!documentId) { toast.error('Upload a final report before submitting.'); return; }
    setBusy(true);
    const result = await submitFinalProject(project.id, documentId, currentUser.id);
    setBusy(false);
    if (!result.ok) toast.error(result.error);
    else toast.success('Final project submitted to the assigned examiner.');
  };
  const forwardAdjustments = async () => {
    setBusy(true);
    const result = await forwardTitleAdjustments(project.id, currentUser.id);
    setBusy(false);
    if (!result.ok) toast.error(result.error);
    else toast.success('The administrator adjustments were sent to the student group.');
  };

  return <>
    <PageHeader title={`${project.title} — ${phaseLabel}`} description={`Project phase · ${project.department}`} actions={<div className="flex items-center gap-2"><StatusBadge status={project.status} />{linkedPhase && <Link className="text-xs font-semibold text-primary" to={ROUTES.projectDetail(linkedPhase.id)}>View {linkedPhase.phase}</Link>}</div>} />
    <div className="mb-5 overflow-x-auto border-b border-border"><nav className="flex min-w-max gap-5" aria-label="Project sections">{detailTabs.map((item) => <button key={item} type="button" onClick={() => setTab(item)} className={`border-b-2 px-1 py-3 text-sm font-medium ${tab === item ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`} aria-current={tab === item ? 'page' : undefined}>{item}</button>)}</nav></div>
    {tab === 'Overview' && <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
      <Card><CardHeader><CardTitle>Project overview</CardTitle></CardHeader><CardContent className="space-y-4">
        <Detail label="Description" value={project.description} />
        <div className="grid gap-4 sm:grid-cols-2"><Detail label="Status" value={project.status} /><Detail label="Progress" value={`${project.progress ?? 0}%`} /><Detail label="Start date" value={formatDate(project.startDate)} /><Detail label="Target completion" value={formatDate(project.endDate)} /></div>
        <Detail label="Group leader" value={groupLeader?.name} /><Detail label="Group members" value={project.memberIds.map((id) => users.find((user) => user.id === id)?.name).filter(Boolean).join(', ') || 'No additional members'} />
        {project.adjustmentNote && <div className="rounded-lg border border-warning/40 bg-warning-soft p-3"><p className="text-sm font-semibold text-warning">Title and proposal adjustments requested</p><p className="mt-1 whitespace-pre-wrap text-sm">{project.adjustmentNote}</p>{currentUser.role === ROLES.ADVISOR && <div className="mt-3"><Button size="sm" loading={busy} disabled={Boolean(project.adjustmentsForwardedAt)} onClick={forwardAdjustments}>{project.adjustmentsForwardedAt ? 'Adjustments sent to group' : 'Forward adjustments to students'}</Button></div>}{currentUser.role === ROLES.STUDENT && (project.ownerId === currentUser.id || project.memberIds?.includes(currentUser.id)) && <Link className="mt-3 inline-flex text-sm font-semibold text-primary" to={ROUTES.submitTitle}>Revise title and proposal</Link>}</div>}
        {seniorOne && <div className="rounded-lg border border-border bg-surface-2 p-3"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">Senior I continuity</p><Link className="text-xs font-semibold text-primary" to={ROUTES.projectDetail(seniorOne.id)}>Open Senior I record</Link></div><p className="mt-1 text-sm text-muted-foreground">{seniorOne.title} · {seniorOne.status}</p>{seniorOneProposal && <div className="mt-3 grid gap-3 sm:grid-cols-2"><Detail label="Research objectives" value={seniorOneProposal.objectives} /><Detail label="Research methodology" value={seniorOneProposal.methodology} /></div>}<p className="mt-2 text-xs text-muted-foreground">{seniorOneDocuments.length} Senior I document(s) · {seniorOneFeedback.length} feedback item(s){seniorOneResult ? ` · Your Senior I result: ${seniorOneResult.finalMark}/100 (Grade ${seniorOneResult.grade ?? gradeForMark(seniorOneResult.finalMark)})` : ''}</p><p className="mt-1 text-xs text-muted-foreground">The approved title and proposal apply to both Senior I and Senior II; progress, assessments, and results are tracked by phase.</p></div>}
        {currentUser.id === project.ownerId && <Link to={ROUTES.group} className="inline-flex text-sm font-semibold text-primary">Manage group</Link>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Project team</CardTitle></CardHeader><CardContent className="space-y-4"><UserCell user={groupLeader} secondary="Group leader" />{project.memberIds.map((id) => <UserCell key={id} user={users.find((user) => user.id === id)} secondary="Group member" />)}<UserCell user={advisor} secondary="Advisor" /><UserCell user={examiner} secondary="Examiner" /><div className="border-t border-border pt-4"><p className="mb-3 text-xs font-semibold text-muted-foreground">Lifecycle</p><Timeline items={timelineFor(project)} current={stageFor(project)} /></div></CardContent></Card>
      {project.status === PROJECT_STATUS.IN_PROGRESS && (project.ownerId === currentUser.id || project.memberIds?.includes(currentUser.id)) && <Card className="lg:col-span-2"><CardHeader><CardTitle>Final submission</CardTitle></CardHeader><CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm text-muted-foreground">When development is complete, any group member can upload a final report and submit it for examiner evaluation.</p><p className="mt-1 text-xs text-muted-foreground">An examiner must be assigned first. Ask the department administrator if no examiner is listed above.</p><label className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted">Upload final report<input type="file" accept={DOCUMENT_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')} className="sr-only" onChange={uploadFinal} disabled={busy} /></label></div><Button loading={busy} disabled={!examiner || (!uploadedFinalId && !projectDocuments.some((document) => document.documentType === 'Final Thesis'))} onClick={submitFinal}>Submit for evaluation</Button></CardContent></Card>}
    </div>}
    {tab === 'Title and Proposal' && <Card><CardHeader><CardTitle>Title and proposal history</CardTitle></CardHeader><CardContent className="space-y-4">{projectProposals.length ? projectProposals.map((proposal) => <div key={proposal.id} className="rounded-lg border border-border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">Version {proposal.version}: {proposal.title}</p><StatusBadge status={proposal.status} /></div><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{proposal.summary}</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><Detail label="Objectives" value={proposal.objectives} /><Detail label="Methodology" value={proposal.methodology} /><Detail label="Scope" value={proposal.scope} /><Detail label="Timeline" value={proposal.timeline} /></div><p className="mt-3 text-xs text-muted-foreground">Submitted {formatDateTime(proposal.submittedDate)}{proposal.reviewedDate ? ` · Reviewed ${formatDateTime(proposal.reviewedDate)}` : ''}</p></div>) : <EmptyState title="No title and proposal history yet" description="The approved title and proposal for this project will appear here." />}</CardContent></Card>}
    {tab === 'Documents' && <Card><CardHeader><CardTitle>Project documents</CardTitle></CardHeader><CardContent>{projectDocuments.length ? <div className="divide-y divide-border">{projectDocuments.map((document) => <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={document.id}><div className="flex items-center gap-3"><FileText className="size-4 text-primary" /><div><p className="text-sm font-medium">{document.name}</p><p className="text-xs text-muted-foreground">{document.documentType} · {formatFileSize(document.fileSize)} · {formatDate(document.uploadedDate)}</p></div></div><span className="text-xs text-muted-foreground">{users.find((user) => user.id === document.uploadedBy)?.name ?? 'Unknown uploader'}</span></div>)}</div> : <EmptyState title="No documents" description="Documents uploaded for this project will appear here." />}<p className="mt-3 text-xs text-muted-foreground">Files are represented by metadata only in this frontend prototype; uploaded bytes are not persisted.</p></CardContent></Card>}
    {tab === 'Progress' && <Card><CardHeader><CardTitle>Progress report history</CardTitle></CardHeader><CardContent>{projectReports.length ? <div className="space-y-4">{projectReports.map((report) => { const attachment = documents.find((document) => document.id === report.documentId); return <article className="border-l-2 border-primary pl-4" key={report.id}><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{report.milestone}</h3><StatusBadge status={report.status} />{report.late && <span className="text-xs text-warning">Late</span>}</div><p className="mt-1 text-xs text-muted-foreground">{formatDateTime(report.reportDate)}</p><p className="mt-2 whitespace-pre-wrap text-sm">{report.content}</p>{attachment && <p className="mt-2 text-xs text-primary">{attachment.name} · {formatFileSize(attachment.fileSize)}</p>}<div className="mt-2 grid gap-3 sm:grid-cols-2"><Detail label="Challenges" value={report.challenges || 'None reported'} /><Detail label="Next steps" value={report.nextSteps || 'Not specified'} /></div>{report.reviewNote && <p className="mt-2 rounded-lg bg-muted p-3 text-sm">Advisor feedback: {report.reviewNote}</p>}</article>; })}</div> : <EmptyState title="No progress history" description="Student progress reports will appear here." />}</CardContent></Card>}
    {tab === 'Feedback' && <Card><CardHeader><CardTitle>Feedback and comments</CardTitle></CardHeader><CardContent>{projectFeedback.length ? <div className="space-y-3">{projectFeedback.map((entry) => <article className="rounded-lg border border-border p-3" key={entry.id}><div className="flex flex-wrap items-center justify-between gap-2"><UserCell user={users.find((user) => user.id === entry.userId)} secondary={entry.decision ?? 'Comment'} />{entry.decision && <StatusBadge status={entry.decision} />}</div><p className="mt-3 whitespace-pre-wrap text-sm">{entry.content}</p><p className="mt-2 text-xs text-muted-foreground">{formatDateTime(entry.createdDate)}</p></article>)}</div> : <EmptyState title="No feedback yet" description="Review feedback associated with this project will appear here." />}</CardContent></Card>}
    {tab === 'Evaluation' && <Card><CardHeader><CardTitle>Published individual results</CardTitle></CardHeader><CardContent>{currentUser.role === ROLES.STUDENT ? studentResult ? <><div className="mb-4 rounded-lg bg-primary-soft p-4"><p className="text-sm font-medium">Final mark (advisor 50 + examiner 50)</p><p className="text-xs text-muted-foreground">Published {formatDateTime(studentResult.publishedAt)}</p><p className="mt-1 text-2xl font-bold text-primary">{studentResult.finalMark}/100 <span className="text-base font-semibold">· Grade {studentResult.grade ?? gradeForMark(studentResult.finalMark)}</span></p></div><div className="grid gap-3 sm:grid-cols-2"><Detail label="Advisor mark (OF/SMU/013)" value={`${studentResult.advisorMark} / 50`} /><Detail label="Examiner mark (OF/UGP/014)" value={`${studentResult.examinerMark} / 50`} /><Detail label="Advisor feedback" value={studentResult.advisorFeedback || 'No written feedback'} /><Detail label="Examiner feedback" value={studentResult.examinerFeedback || 'No written feedback'} /><Detail label="Overall feedback" value={studentResult.overallFeedback || 'No overall feedback'} /></div></> : <div className="rounded-lg bg-warning-soft p-4"><p className="font-medium">{assessmentStarted ? 'Assessment in Progress' : 'Awaiting final submission'}</p><p className="mt-1 text-sm">{assessmentStarted ? 'Your individual result will appear only after both the advisor and examiner submit their assessments.' : 'Your individual result will appear after the phase is submitted and both evaluators complete their assessments.'}</p></div> : visibleResults.length ? <div className="space-y-3">{visibleResults.map((result) => <div key={result.id} className="rounded-lg border border-border p-3"><div className="flex justify-between gap-3"><p className="font-medium">{users.find((user) => user.id === result.studentId)?.name}</p><strong>{result.finalMark}/100 · Grade {result.grade ?? gradeForMark(result.finalMark)}</strong></div><p className="mt-1 text-xs text-muted-foreground">Published {formatDateTime(result.publishedAt)}</p></div>)}</div> : <EmptyState title={assessmentStarted ? 'Assessment in Progress' : 'Awaiting final submission'} description={assessmentStarted ? 'Combined individual results appear after both assigned evaluators submit.' : 'Results are available after the final project phase is submitted and graded.'} />}
      {[ROLES.ADMIN, ROLES.SYSADMIN].includes(currentUser.role) && <section className="mt-5 border-t border-border pt-4"><h3 className="mb-3 text-sm font-semibold">Assessment records (administrator view)</h3>{evaluations.filter((assessment) => assessment.projectId === project.id).length ? <div className="space-y-3">{evaluations.filter((assessment) => assessment.projectId === project.id).map((assessment) => <article key={assessment.id} className="rounded-lg border border-border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{assessment.evaluatorRole === ROLES.ADVISOR ? 'Advisor' : 'Examiner'} · {users.find((user) => user.id === assessment.evaluatorId)?.name ?? 'Evaluator'}</p><StatusBadge status={assessment.status} /></div>{Object.entries(assessment.studentAssessments ?? {}).map(([studentId, studentAssessment]) => <div className="mt-3 border-t border-border pt-3" key={studentId}><p className="text-sm font-medium">{users.find((user) => user.id === studentId)?.name ?? 'Student'}</p><div className="mt-2 grid gap-2 sm:grid-cols-2">{assessment.rubric.map((criterion) => <p className="text-xs text-muted-foreground" key={criterion.id}>{criterion.label}: {studentAssessment.marks?.[criterion.id] ?? '—'} / {criterion.maxMark}</p>)}</div><p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{studentAssessment.feedback || 'No feedback'}</p></div>)}</article>)}</div> : <EmptyState title="No assessment records" description="Draft and submitted evaluator records will appear here." />}</section>}
    </CardContent></Card>}
    {tab === 'Plagiarism' && (<div className="space-y-5"><Card><CardHeader><CardTitle>Plagiarism &amp; Similarity Analysis</CardTitle></CardHeader><CardContent><p className="mb-4 text-sm text-muted-foreground">Upload a research document to check for similarity against the university research database and academic publications. This tool assists human review. It does not make final academic decisions.</p><PlagiarismPanel projectId={project.id} canManage={[ROLES.ADVISOR, ROLES.EXAMINER, ROLES.ADMIN, ROLES.SYSADMIN].includes(currentUser.role)} /></CardContent></Card></div>)}
    {tab === 'Meetings' && <div className="grid gap-5 lg:grid-cols-2">{canRecordMeeting && <Card><CardHeader><CardTitle>Record meeting attendance</CardTitle></CardHeader><CardContent><form onSubmit={submitMeeting} className="space-y-4"><Field label="Meeting date" htmlFor="meeting-date" required><Input id="meeting-date" type="date" required value={meetingForm.date} onChange={(event) => setMeetingForm({ ...meetingForm, date: event.target.value })} /></Field><Field label="Topic" htmlFor="meeting-topic"><Input id="meeting-topic" value={meetingForm.topic} onChange={(event) => setMeetingForm({ ...meetingForm, topic: event.target.value })} /></Field><Field label="Attendance" htmlFor="meeting-attendance"><Select id="meeting-attendance" value={meetingForm.attendance} onChange={(event) => setMeetingForm({ ...meetingForm, attendance: event.target.value })}><option>Attended</option><option>Absent</option><option>Excused</option></Select></Field><Field label="Notes" htmlFor="meeting-notes"><Textarea id="meeting-notes" rows={3} value={meetingForm.notes} onChange={(event) => setMeetingForm({ ...meetingForm, notes: event.target.value })} /></Field><Button type="submit" loading={busy}>Save attendance</Button></form></CardContent></Card>}<Card className={!canRecordMeeting ? 'lg:col-span-2' : ''}><CardHeader><CardTitle>Meeting history</CardTitle></CardHeader><CardContent>{projectMeetings.length ? <div className="space-y-3">{projectMeetings.map((meeting) => <article className="rounded-lg border border-border p-3" key={meeting.id}><div className="flex items-start justify-between gap-3"><div><p className="font-medium">{meeting.topic || 'Project meeting'}</p><p className="text-xs text-muted-foreground">{formatDate(meeting.date)} · {users.find((user) => user.id === meeting.userId)?.name}</p></div><StatusBadge status={meeting.attendance} /></div>{meeting.notes && <p className="mt-2 text-sm text-muted-foreground">{meeting.notes}</p>}</article>)}</div> : <EmptyState icon={CalendarDays} title="No meeting records" description="Meeting attendance records for this project will appear here." />}</CardContent></Card></div>}
  </>;
}

export function GroupsPage() {
  const { currentUser } = useAuth();
  const { users, projects, updateProjectGroup } = useData();
  const toast = useToast();
  const mine = projects.filter((project) => project.ownerId === currentUser.id);
  const [projectId, setProjectId] = useState(mine[0]?.id ?? '');
  const project = mine.find((item) => item.id === projectId);
  const [memberIds, setMemberIds] = useState(project?.memberIds ?? []);
  const [studentIdSearch, setStudentIdSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const students = users.filter((user) => user.role === ROLES.STUDENT && user.status === 'Active' && user.id !== project?.ownerId);
  const matchingStudents = studentIdSearch.trim()
    ? students.filter((student) => student.idNumber?.toLowerCase().includes(studentIdSearch.trim().toLowerCase()) && !memberIds.includes(student.id))
    : [];
  const onSelectProject = (id) => { setProjectId(id); setMemberIds(mine.find((item) => item.id === id)?.memberIds ?? []); setStudentIdSearch(''); };
  const save = async () => {
    if (!project) return;
    setBusy(true);
    const result = await updateProjectGroup(project.id, memberIds, currentUser.id);
    setBusy(false);
    if (!result.ok) toast.error(result.error);
    else toast.success('Project group updated.');
  };
  return <>
    <PageHeader title="Research group" description="Manage the members associated with your project." />
    {!mine.length ? <Card><EmptyState icon={Users} title="No project group yet" description="Submit a research title to establish a project and group." /></Card> : <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Group membership</CardTitle></CardHeader><CardContent className="space-y-4"><Field label="Project" htmlFor="group-project"><Select id="group-project" value={projectId} onChange={(event) => onSelectProject(event.target.value)}>{mine.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</Select></Field><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">Group leader</p><p className="mt-1 text-sm font-medium">{users.find((user) => user.id === project?.ownerId)?.name ?? '—'}</p></div><Field label="Add group members by student ID number" htmlFor="group-member-search" hint="Enter all or part of a student ID number, then select a matching student."><Input id="group-member-search" value={studentIdSearch} onChange={(event) => setStudentIdSearch(event.target.value)} placeholder="Search student ID number" autoComplete="off" /></Field>{studentIdSearch.trim() && <div className="max-h-48 overflow-y-auto rounded-lg border border-border">{matchingStudents.length ? matchingStudents.map((student) => <button key={student.id} type="button" className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-muted" onClick={() => { setMemberIds((current) => [...current, student.id]); setStudentIdSearch(''); }}><span className="text-sm font-medium">{student.idNumber || 'No ID number'}</span><span className="text-sm text-muted-foreground">{student.name} · {student.department}</span></button>) : <p className="px-3 py-2 text-sm text-muted-foreground">No active students found with that ID number.</p>}</div>}{memberIds.length > 0 && <div className="space-y-2"><p className="text-sm font-medium">Selected group members</p>{memberIds.map((id) => { const student = users.find((user) => user.id === id); return student ? <div key={id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"><span className="text-sm">{student.idNumber ? `${student.idNumber} · ` : ''}{student.name}</span><button type="button" className="text-xs font-medium text-danger hover:underline" onClick={() => setMemberIds((current) => current.filter((memberId) => memberId !== id))} aria-label={`Remove ${student.name} from group`}>Remove</button></div> : null; })}</div>}<Button onClick={save} loading={busy}>Save group</Button></CardContent></Card>
      <Card><CardHeader><CardTitle>Current members</CardTitle></CardHeader><CardContent className="space-y-3"><UserCell user={users.find((user) => user.id === project?.ownerId)} secondary="Group leader" />{(project?.memberIds ?? []).map((id) => <UserCell key={id} user={users.find((user) => user.id === id)} secondary="Group member" />)}{!project?.memberIds?.length && <p className="text-sm text-muted-foreground">No additional members are currently listed.</p>}<p className="border-t border-border pt-3 text-xs text-muted-foreground">Only the group leader can edit the group roster. Changes are recorded in the prototype audit log.</p></CardContent></Card>
    </div>}
  </>;
}

function Detail({ label, value }) {
  return <div><p className="mb-1 text-xs font-semibold text-muted-foreground">{label}</p><p className="whitespace-pre-wrap text-sm text-foreground">{value || '—'}</p></div>;
}

function timelineFor(project) {
  const stages = [
    { label: 'Title submitted', date: project.createdAt },
    { label: 'Title approved', date: project.approvedDate },
    { label: 'Advisor assigned', date: project.advisorHistory?.at(-1)?.assignedAt },
    { label: 'Proposal submitted', date: null },
    { label: 'Proposal approved', date: null },
    { label: 'Project in progress', date: project.startDate },
    { label: 'Final report submitted', date: null },
    { label: 'Evaluation complete', date: project.completionDate },
  ];
  return stages.map((stage, index) => ({ ...stage, done: index < stageFor(project), active: index === stageFor(project) }));
}

function stageFor(project) {
  if (project.status === PROJECT_STATUS.COMPLETED || project.status === PROJECT_STATUS.CLOSED) return 7;
  if (project.status === PROJECT_STATUS.FINAL_SUBMITTED) return 6;
  if (project.status === PROJECT_STATUS.IN_PROGRESS) return 5;
  if (project.status === PROJECT_STATUS.PROPOSED) return 3;
  if (project.advisorId) return 2;
  return 1;
}
