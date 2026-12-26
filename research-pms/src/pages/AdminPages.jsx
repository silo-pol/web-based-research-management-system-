import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BarChart3, CheckCircle2, ClipboardCheck, FolderKanban, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { ASSESSMENT_STATUS, DEPARTMENTS, PROJECT_PHASE, PROJECT_STATUS, PROPOSAL_STATUS, ROLES, ROUTES, TITLE_STATUS, USER_STATUS, gradeForMark } from '@/data/constants';
import { formatDate, formatDateTime } from '@/lib/format';
import { assessTitleOriginality } from '@/lib/titleOriginality';
import { PageHeader } from '@/components/layout/PageHeader';
import { UserCell } from '@/components/domain/UserCell';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { StatusDonut } from '@/components/charts/StatusDonut';
import { TrendLine } from '@/components/charts/TrendLine';
import { WorkloadBar } from '@/components/charts/WorkloadBar';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { Table } from '@/components/ui/Table';

export function AdminDashboard() {
  const { users, projects, titles, proposals, evaluations, publishedResults } = useData();
  const seniorOneProjects = projects.filter((project) => project.phase === PROJECT_PHASE.SENIOR_I);
  const seniorTwoProjects = projects.filter((project) => project.phase === PROJECT_PHASE.SENIOR_II);
  const submittedPhases = projects.filter((project) => project.status === PROJECT_STATUS.FINAL_SUBMITTED);
  const awaitingAdvisor = submittedPhases.filter((project) => !evaluations.some((item) => item.projectId === project.id && item.evaluatorRole === ROLES.ADVISOR && item.status === ASSESSMENT_STATUS.SUBMITTED)).length;
  const awaitingExaminer = submittedPhases.filter((project) => !evaluations.some((item) => item.projectId === project.id && item.evaluatorRole === ROLES.EXAMINER && item.status === ASSESSMENT_STATUS.SUBMITTED)).length;
  const activeAdvisors = users.filter((user) => user.role === ROLES.ADVISOR && user.status === USER_STATUS.ACTIVE);
  const statusData = Object.values(PROJECT_STATUS).map((name) => ({ name, value: projects.filter((project) => project.status === name).length })).filter((item) => item.value);
  const workload = activeAdvisors.map((user) => ({ name: user.name.replace(/^(Dr\\.?|Mr\\.?|Ms\\.?|Prof\\.?)\\s+/i, ''), projects: projects.filter((project) => project.advisorId === user.id && ![PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CLOSED].includes(project.status)).length }));
  const trend = recentMonthlyTrend(titles, projects);
  const pendingTitles = titles.filter((title) => title.status === TITLE_STATUS.PENDING);
  const overdue = projects.filter((project) => project.nextReportDue && new Date(project.nextReportDue) < new Date() && ![PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CLOSED].includes(project.status));
  const completedRate = projects.length ? Math.round(projects.filter((project) => project.status === PROJECT_STATUS.COMPLETED).length / projects.length * 100) : 0;

  return <>
    <PageHeader title="Department analytics" description="A snapshot of project lifecycle, approvals, and advisor workload." />
    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={FolderKanban} label="Total project phases" value={projects.length} />
      <Metric icon={ClipboardCheck} label="Pending titles" value={pendingTitles.length} />
      <Metric icon={Users} label="Active advisors" value={activeAdvisors.length} />
      <Metric icon={BarChart3} label="Completion rate" value={`${completedRate}%`} />
    </div>
    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={FolderKanban} label="Senior I phases" value={seniorOneProjects.length} />
      <Metric icon={FolderKanban} label="Senior II phases" value={seniorTwoProjects.length} />
      <Metric icon={ClipboardCheck} label="Awaiting advisor assessment" value={awaitingAdvisor} />
      <Metric icon={ClipboardCheck} label="Awaiting examiner assessment" value={awaitingExaminer} />
      <Metric icon={ClipboardCheck} label="Submitted phases" value={submittedPhases.length} />
      <Metric icon={ClipboardCheck} label="Published individual results" value={publishedResults.length} />
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <Card><CardHeader><CardTitle>Project status</CardTitle></CardHeader><CardContent><StatusDonut data={statusData} /></CardContent></Card>
      <Card><CardHeader><CardTitle>Submissions and approvals</CardTitle></CardHeader><CardContent><TrendLine data={trend} /></CardContent></Card>
      <Card><CardHeader><CardTitle>Advisor workload</CardTitle></CardHeader><CardContent><WorkloadBar data={workload} /></CardContent></Card>
      <Card><CardHeader action={<Link to={ROUTES.titleReviews} className="text-xs font-semibold text-primary">Review queue</Link>}><CardTitle>Recent title submissions</CardTitle></CardHeader><CardContent className="space-y-3">{pendingTitles.slice(0, 4).map((title) => <div className="flex items-start justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0" key={title.id}><div className="min-w-0"><p className="truncate text-sm font-medium">{title.title}</p><p className="mt-1 text-xs text-muted-foreground">{formatDate(title.submittedDate)}</p></div><StatusBadge status={title.status} /></div>)}{!pendingTitles.length && <p className="text-sm text-muted-foreground">No pending title submissions.</p>}</CardContent></Card>
      <Card className="xl:col-span-2"><CardHeader><CardTitle>Overdue progress reports</CardTitle></CardHeader><CardContent>{overdue.length ? <div className="divide-y divide-border">{overdue.map((project) => <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={project.id}><div><p className="text-sm font-medium">{project.title}</p><p className="text-xs text-muted-foreground">Due {formatDate(project.nextReportDue)}</p></div><UserCell user={users.find((user) => user.id === project.advisorId)} secondary="Advisor" /></div>)}</div> : <p className="text-sm text-muted-foreground">No overdue projects at this time.</p>}</CardContent></Card>
    </div>
    <div className="mt-5 grid gap-4 sm:grid-cols-2"><Link to={ROUTES.advisorAssignment}><Button variant="outline" className="w-full">Manage advisor assignments</Button></Link><Link to={ROUTES.reports}><Button variant="outline" className="w-full">Generate administrative report</Button></Link></div>
  </>;
}

export function TitleReviewsPage() {
  const { titles, projects, proposals, historicalProjects, users, reviewTitle } = useData();
  const { currentUser } = useAuth();
  const toast = useToast();
  const pending = titles.filter((title) => title.status === TITLE_STATUS.PENDING);
  const packets = [...new Set(pending.map((title) => title.submissionId ?? title.id))]
    .map((packetId) => pending.filter((title) => (title.submissionId ?? title.id) === packetId));
  const [selectedByPacket, setSelectedByPacket] = useState({});
  const [decisionDialog, setDecisionDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState(null);
  const decide = async (packet, decision, feedback = '', selectedTitleId = null) => {
    const packetTitle = packet[0];
    setBusyId(packetTitle.id);
    const result = await reviewTitle(packetTitle.id, decision, currentUser.id, feedback, selectedTitleId);
    setBusyId(null);
    if (!result.ok) { toast.error(result.error); return false; }
    toast.success(decision === TITLE_STATUS.APPROVED ? 'Selected title and proposal approved for Senior I and Senior II.' : decision === TITLE_STATUS.REVISION_REQUIRED ? 'Adjustments requested and the assigned advisor notified.' : 'All options rejected with feedback.');
    return true;
  };
  const submitDecision = async (event) => {
    event.preventDefault();
    if (!decisionDialog || !reason.trim()) return;
    const packet = packets.find((items) => items[0].id === decisionDialog.packetTitleId);
    if (!packet) return;
    if (await decide(packet, decisionDialog.decision, reason, decisionDialog.selectedTitleId)) { setDecisionDialog(null); setReason(''); }
  };
  return <>
    <PageHeader title="Title and proposal reviews" description="Review each group packet, then approve one title and proposal, request adjustments, or reject all options." />
    {packets.length ? <div className="space-y-4">{packets.map((packet) => {
      const packetId = packet[0].submissionId ?? packet[0].id;
      const selectedTitleId = selectedByPacket[packetId] ?? packet[0].id;
      const group = [packet[0].submittedBy, ...(packet[0].memberIds ?? [])]
        .map((id) => users.find((user) => user.id === id)).filter(Boolean);
      const selectedOption = packet.find((title) => title.id === selectedTitleId);
      const canApprove = (packet.length >= 3 || Boolean(packet[0].projectId))
        && Boolean(selectedOption?.proposal)
        && ['summary', 'objectives', 'methodology', 'scope', 'timeline'].every((field) => selectedOption.proposal[field]?.trim());
      return <Card key={packetId}><CardHeader><div><CardTitle>Group title and proposal packet · {packet.length} option{packet.length === 1 ? '' : 's'}</CardTitle><p className="mt-1 text-xs text-muted-foreground">Submitted {formatDateTime(packet[0].submittedDate)}</p></div><StatusBadge status={packet[0].status} /></CardHeader><CardContent className="space-y-4">
        <div className="flex flex-wrap gap-3">{group.map((student) => <UserCell key={student.id} user={student} secondary={student.id === packet[0].submittedBy ? 'Group leader' : 'Group member'} />)}</div>
        {packet.map((title, index) => {
          const originality = assessTitleOriginality(title, { projects, proposals, titles, historicalProjects });
          return <article key={title.id} className="rounded-lg border border-border p-4">
            <label className="mb-3 flex cursor-pointer items-center gap-2 text-sm font-semibold"><input type="radio" name={`selected-option-${packetId}`} value={title.id} checked={selectedTitleId === title.id} onChange={() => setSelectedByPacket((current) => ({ ...current, [packetId]: title.id }))} />Option {title.optionNumber ?? index + 1}: {title.title}</label>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{title.abstract}</p>
            {title.proposal ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{[['summary', 'Proposal summary'], ['objectives', 'Objectives'], ['methodology', 'Methodology'], ['scope', 'Scope'], ['timeline', 'Timeline']].map(([key, label]) => <div key={key}><p className="text-xs font-semibold text-muted-foreground">{label}</p><p className="mt-1 whitespace-pre-wrap text-sm">{title.proposal[key] || '—'}</p></div>)}</div> : <p className="mt-3 text-sm text-danger">Proposal details are missing; this legacy title cannot be approved.</p>}
            {originality.isDuplicate ? (
              <div role="status" className="mt-3 rounded-lg border border-danger/30 bg-danger-soft p-3 text-danger">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <AlertTriangle className="size-4 shrink-0" />
                  Already Exists / Already Been Done ({originality.overallSimilarity}% match)
                </p>
                <p className="mt-1 text-xs">{originality.message}</p>
                {originality.matches.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                    {originality.matches.map((match, matchIdx) => (
                      <li key={`${match.title}-${matchIdx}`}>
                        <span className="font-medium">{match.title}</span> · {match.sourceLabel} ({match.status}{match.year ? `, ${match.year}` : ''}) — {match.similarity}% match
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div role="status" className="mt-3 rounded-lg border border-success/30 bg-success-soft p-3 text-success">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <CheckCircle2 className="size-4 shrink-0" />
                  New Title &amp; Proposal — Not Done Before
                </p>
                <p className="mt-1 text-xs">{originality.message}</p>
              </div>
            )}
          </article>;
        })}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" loading={busyId === packet[0].id} disabled={!canApprove} onClick={() => decide(packet, TITLE_STATUS.APPROVED, '', selectedTitleId)}>Approve selected option for Senior I and II</Button>
          <Button size="sm" variant="outline" onClick={() => { setDecisionDialog({ packetTitleId: packet[0].id, selectedTitleId, decision: TITLE_STATUS.REVISION_REQUIRED }); setReason(''); }}>Request adjustments on selected</Button>
          <Button size="sm" variant="outline" onClick={() => { setDecisionDialog({ packetTitleId: packet[0].id, selectedTitleId: null, decision: TITLE_STATUS.REJECTED }); setReason(''); }}>Reject all options</Button>
        </div>
      </CardContent></Card>;
    })}</div> : <Card><EmptyState icon={ClipboardCheck} title="Review queue is clear" description="New group title and proposal packets will appear here." /></Card>}
    <Modal open={Boolean(decisionDialog)} onClose={() => setDecisionDialog(null)} title={decisionDialog?.decision === TITLE_STATUS.REVISION_REQUIRED ? 'Request title and proposal adjustments' : 'Reject all title and proposal options'} description={decisionDialog?.decision === TITLE_STATUS.REVISION_REQUIRED ? 'Describe the changes required. The assigned advisor will receive the instructions to pass on to the group.' : 'Provide a reason explaining why none of the options are accepted.'} footer={<><Button variant="outline" onClick={() => setDecisionDialog(null)}>Cancel</Button><Button type="submit" form="title-review-decision" loading={busyId === decisionDialog?.packetTitleId} disabled={!reason.trim()}>{decisionDialog?.decision === TITLE_STATUS.REVISION_REQUIRED ? 'Request adjustments' : 'Reject all options'}</Button></>}>
      <form id="title-review-decision" onSubmit={submitDecision}><Field label={decisionDialog?.decision === TITLE_STATUS.REVISION_REQUIRED ? 'Required adjustments' : 'Rejection reason'} htmlFor="title-review-reason" required><Textarea id="title-review-reason" required minLength={5} rows={5} value={reason} onChange={(event) => setReason(event.target.value)} /></Field></form>
    </Modal>
  </>;
}

export function AdvisorAssignmentPage() {
  const { currentUser } = useAuth();
  const { projects, users, assignAdvisor } = useData();
  const toast = useToast();
  const advisors = users.filter((user) => user.role === ROLES.ADVISOR && user.status === USER_STATUS.ACTIVE);
  const candidates = projects.filter((project) => [PROJECT_STATUS.APPROVED, PROJECT_STATUS.PROPOSED, PROJECT_STATUS.IN_PROGRESS].includes(project.status) || (project.status === PROJECT_STATUS.DRAFT && (project.phase === PROJECT_PHASE.SENIOR_II || project.adjustmentNote)));
  const [selection, setSelection] = useState({});
  const [busyId, setBusyId] = useState(null);
  const workload = (advisorId) => projects.filter((project) => project.advisorId === advisorId && ![PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CLOSED].includes(project.status)).length;
  const assign = async (project) => {
    const advisorId = selection[project.id] ?? project.advisorId;
    if (!advisorId) { toast.error('Select a advisor before assigning this project.'); return; }
    setBusyId(project.id);
    const result = await assignAdvisor(project.id, advisorId, currentUser.id);
    setBusyId(null);
    if (!result.ok) toast.error(result.error);
    else toast.success('Advisor assignment updated.');
  };
  return <>
    <PageHeader title="Advisor assignment" description="Assign or reassign active advisors and review their current workloads." />
    <Card className="mb-5"><CardHeader><CardTitle>Advisor capacity</CardTitle></CardHeader><CardContent><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{advisors.map((advisor) => <div className="rounded-lg border border-border p-3" key={advisor.id}><UserCell user={advisor} secondary={advisor.department} /><p className="mt-3 text-xs text-muted-foreground">Active projects: <strong className="text-foreground">{workload(advisor.id)} / {advisor.capacity ?? 'No limit set'}</strong></p>{advisor.expertise?.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Expertise: {advisor.expertise.join(', ')}</p>}</div>)}</div>{!advisors.length && <p className="text-sm text-muted-foreground">No active advisors are available.</p>}</CardContent></Card>
    <Card><CardHeader><CardTitle>Project phase assignments</CardTitle></CardHeader><CardContent>{candidates.length ? <div className="divide-y divide-border">{candidates.map((project) => <div className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(14rem,18rem)_auto] md:items-center" key={project.id}><div className="min-w-0"><p className="font-medium">{project.title}</p><p className="mt-1 text-xs text-muted-foreground">{project.phase ?? PROJECT_PHASE.SENIOR_I} · {users.find((user) => user.id === project.ownerId)?.name ?? 'Student'} · {project.department}</p><div className="mt-2"><StatusBadge status={project.status} /></div></div><Field label="Advisor" htmlFor={`advisor-${project.id}`}><Select id={`advisor-${project.id}`} value={selection[project.id] ?? project.advisorId ?? ''} onChange={(event) => setSelection((current) => ({ ...current, [project.id]: event.target.value }))}><option value="">Choose advisor</option>{advisors.map((advisor) => <option value={advisor.id} key={advisor.id}>{advisor.name} ({workload(advisor.id)}/{advisor.capacity ?? '∞'})</option>)}</Select></Field><Button size="sm" loading={busyId === project.id} disabled={!advisors.length} onClick={() => assign(project)}>{project.advisorId ? 'Update' : 'Assign'}</Button></div>)}</div> : <p className="text-sm text-muted-foreground">No project phases need assignment.</p>}</CardContent></Card>
  </>;
}

export function ProjectsOverviewPage() {
  const { projects, users, assignExaminer } = useData();
  const { currentUser } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState('All');
  const [department, setDepartment] = useState('All');
  const [query, setQuery] = useState('');
  const examiners = users.filter((user) => user.role === ROLES.EXAMINER && user.status === USER_STATUS.ACTIVE);
  const [examinerByProject, setExaminerByProject] = useState({});
  const [busyId, setBusyId] = useState(null);
  const filtered = projects.filter((project) => (status === 'All' || project.status === status) && (department === 'All' || project.department === department) && project.title.toLowerCase().includes(query.toLowerCase()));
  const assign = async (project) => {
    const examinerId = examinerByProject[project.id] ?? project.examinerId;
    if (!examinerId) { toast.error('Select an examiner first.'); return; }
    setBusyId(project.id);
    const result = await assignExaminer(project.id, examinerId, currentUser.id);
    setBusyId(null);
    if (!result.ok) toast.error(result.error);
    else toast.success('Examiner assigned.');
  };
  const columns = [
    { key: 'title', label: 'Project' },
    { key: 'phase', label: 'Phase' },
    { key: 'student', label: 'Student' },
    { key: 'advisor', label: 'Advisor' },
    { key: 'status', label: 'Status' },
    { key: 'examiner', label: 'Examiner' },
  ];
  return <>
    <PageHeader title="Projects overview" description="Search and filter department projects. Assign examiners to projects awaiting final evaluation." />
    <div className="mb-4 grid gap-3 sm:grid-cols-3"><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search project titles" aria-label="Search projects" /><Select value={status} onChange={(event) => setStatus(event.target.value)}><option>All</option>{Object.values(PROJECT_STATUS).map((item) => <option key={item}>{item}</option>)}</Select><Select value={department} onChange={(event) => setDepartment(event.target.value)}><option>All</option>{DEPARTMENTS.map((item) => <option key={item}>{item}</option>)}</Select></div>
    <Card><CardContent standalone><Table columns={columns} rows={filtered} pageSize={8} renderCell={(project, key) => {
      if (key === 'title') return <Link className="font-medium text-primary hover:underline" to={ROUTES.projectDetail(project.id)}>{project.title}</Link>;
      if (key === 'phase') return project.phase ?? PROJECT_PHASE.SENIOR_I;
      if (key === 'student') return users.find((user) => user.id === project.ownerId)?.name ?? '—';
      if (key === 'advisor') return users.find((user) => user.id === project.advisorId)?.name ?? 'Unassigned';
      if (key === 'status') return <StatusBadge status={project.status} />;
      if (key === 'examiner') return <div className="flex min-w-52 items-center gap-2"><Select aria-label={`Examiner for ${project.title}`} value={examinerByProject[project.id] ?? project.examinerId ?? ''} onChange={(event) => setExaminerByProject((current) => ({ ...current, [project.id]: event.target.value }))}><option value="">Unassigned</option>{examiners.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</Select><Button size="sm" variant="outline" loading={busyId === project.id} disabled={!examiners.length} onClick={() => assign(project)}>Save</Button></div>;
      return '—';
    }} empty={<EmptyState icon={FolderKanban} title="No projects match" description="Adjust filters to see project records." />} /></CardContent></Card>
  </>;
}

export function ReportsPage() {
  const { currentUser } = useAuth();
  const { projects, titles, proposals, users, evaluations, publishedResults, recordReportActivity } = useData();
  const toast = useToast();
  const [type, setType] = useState('Project completion');
  const [department, setDepartment] = useState('All');
  const [status, setStatus] = useState('All');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [generated, setGenerated] = useState(false);
  const statusOptions = type === 'Submissions'
    ? Object.values(TITLE_STATUS)
    : type === 'Approval rates'
      ? [...new Set([...Object.values(TITLE_STATUS), ...Object.values(PROPOSAL_STATUS)])]
      : ['Advisor workload', 'Individual grades'].includes(type)
        ? []
        : Object.values(PROJECT_STATUS);
  const filteredProjects = projects.filter((project) => (department === 'All' || project.department === department) && (type !== 'Project completion' || status === 'All' || project.status === status) && (type === 'Individual grades' || !from || project.createdAt >= from) && (type === 'Individual grades' || !to || project.createdAt.slice(0, 10) <= to));
  const filteredTitles = titles.filter((title) => {
    const owner = users.find((user) => user.id === title.submittedBy);
    return (department === 'All' || owner?.department === department) && (!['Submissions', 'Approval rates'].includes(type) || status === 'All' || title.status === status) && (!from || title.submittedDate >= from) && (!to || title.submittedDate.slice(0, 10) <= to);
  });
  const filteredProposals = proposals.filter((proposal) => {
    const project = projects.find((item) => item.id === proposal.projectId);
    return (department === 'All' || project?.department === department) && (type !== 'Approval rates' || status === 'All' || proposal.status === status) && (!from || proposal.submittedDate >= from) && (!to || proposal.submittedDate.slice(0, 10) <= to);
  });
  const rows = useMemo(() => type === 'Submissions' ? filteredTitles.map((title) => ({ Date: formatDate(title.submittedDate), Title: title.title, Student: users.find((user) => user.id === title.submittedBy)?.name ?? '', Status: title.status })) : type === 'Advisor workload' ? users.filter((user) => user.role === ROLES.ADVISOR && (department === 'All' || user.department === department)).map((user) => ({ Advisor: user.name, Department: user.department, 'Active project phases': filteredProjects.filter((project) => project.advisorId === user.id && ![PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CLOSED].includes(project.status)).length, Capacity: user.capacity ?? '' })) : type === 'Approval rates' ? [{ Metric: 'Titles submitted', Value: filteredTitles.length }, { Metric: 'Titles approved', Value: filteredTitles.filter((title) => title.status === TITLE_STATUS.APPROVED).length }, { Metric: 'Proposals submitted', Value: filteredProposals.length }, { Metric: 'Proposals approved', Value: filteredProposals.filter((proposal) => proposal.status === PROPOSAL_STATUS.APPROVED).length }] : type === 'Individual grades' ? filteredProjects.flatMap((project) => {
    const students = [...new Set([project.ownerId, ...(project.memberIds ?? [])].filter(Boolean))];
    const submittedAssessments = evaluations.filter((assessment) => assessment.projectId === project.id
      && assessment.status === ASSESSMENT_STATUS.SUBMITTED
      && (!from || (assessment.submittedAt ?? '') >= from)
      && (!to || (assessment.submittedAt ?? '').slice(0, 10) <= to));
    if (!submittedAssessments.length) return [];
    return students.map((studentId) => {
      const advisor = submittedAssessments.find((assessment) => assessment.evaluatorRole === ROLES.ADVISOR);
      const examiner = submittedAssessments.find((assessment) => assessment.evaluatorRole === ROLES.EXAMINER);
      const result = publishedResults.find((item) => item.projectId === project.id && item.studentId === studentId);
      const assessmentMark = (assessment) => assessment?.rubric.reduce((sum, criterion) => (
        sum + Number(assessment.studentAssessments?.[studentId]?.marks?.[criterion.id] ?? 0)
      ), 0) ?? '';
      return {
        Phase: project.phase ?? PROJECT_PHASE.SENIOR_I,
        Project: project.title,
        Student: users.find((user) => user.id === studentId)?.name ?? '',
        Department: project.department,
        'Advisor mark /50 (OF/SMU/013)': advisor ? assessmentMark(advisor) : 'Pending',
        'Examiner mark /50 (OF/UGP/014)': examiner ? assessmentMark(examiner) : 'Pending',
        'Final mark /100': result?.finalMark ?? 'Pending both submissions',
        Grade: result ? (result.grade ?? gradeForMark(result.finalMark)) : 'Pending both submissions',
        'Grades submitted': advisor && examiner ? 'Both' : advisor ? 'Advisor' : 'Examiner',
      };
    });
  }) : filteredProjects.flatMap((project) => {
    const studentIds = [...new Set([project.ownerId, ...(project.memberIds ?? [])].filter(Boolean))];
    return studentIds.map((studentId) => ({
      Project: project.title,
      Phase: project.phase ?? PROJECT_PHASE.SENIOR_I,
      Student: users.find((user) => user.id === studentId)?.name ?? '',
      Department: project.department,
      Status: project.status,
      Progress: `${project.progress ?? 0}%`,
      'Final mark /100': publishedResults.find((result) => result.projectId === project.id && result.studentId === studentId)?.finalMark ?? '',
      Grade: (() => { const r = publishedResults.find((result) => result.projectId === project.id && result.studentId === studentId); return r ? (r.grade ?? gradeForMark(r.finalMark)) : ''; })(),
    }));
  }), [type, filteredTitles, filteredProjects, filteredProposals, users, evaluations, publishedResults, department, from, to]);
  const columns = rows.length ? Object.keys(rows[0]).map((key) => ({ key, label: key })) : [];
  const generate = async () => {
    const result = await recordReportActivity(currentUser.id, 'CREATE', `Generated ${type} report (${rows.length} rows)`);
    if (!result.ok) { toast.error(result.error); return; }
    setGenerated(true);
  };
  const exportCsv = async () => {
    if (!rows.length) return;
    const result = await recordReportActivity(currentUser.id, 'EXPORT', `Exported ${type} report as CSV`);
    if (!result.ok) { toast.error(result.error); return; }
    const csv = [columns.map((column) => escapeCsv(column.label)).join(','), ...rows.map((row) => columns.map((column) => escapeCsv(row[column.key])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `researchhub-${type.toLowerCase().replaceAll(' ', '-')}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };
  const exportPdf = async () => {
    const result = await recordReportActivity(currentUser.id, 'EXPORT', `Printed ${type} report as PDF`);
    if (!result.ok) { toast.error(result.error); return; }
    window.print();
  };
  return <>
    <PageHeader title="Administrative reports" description="Generate filtered summaries for submissions, approvals, workload, and project completion." />
    <Card className="mb-5 no-print"><CardHeader><CardTitle>Report filters</CardTitle></CardHeader><CardContent><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Field label="Report type" htmlFor="report-type"><Select id="report-type" value={type} onChange={(event) => { setType(event.target.value); setStatus('All'); setGenerated(false); }}><option>Project completion</option><option>Submissions</option><option>Approval rates</option><option>Advisor workload</option><option>Individual grades</option></Select></Field>
      <Field label="Department" htmlFor="report-department"><Select id="report-department" value={department} onChange={(event) => { setDepartment(event.target.value); setGenerated(false); }}><option>All</option>{DEPARTMENTS.map((item) => <option key={item}>{item}</option>)}</Select></Field>
      <Field label="Status" htmlFor="report-status"><Select id="report-status" value={status} disabled={!statusOptions.length} onChange={(event) => { setStatus(event.target.value); setGenerated(false); }}><option>All</option>{statusOptions.map((item) => <option key={item}>{item}</option>)}</Select></Field>
      <Field label="From" htmlFor="report-from"><Input id="report-from" type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setGenerated(false); }} /></Field>
      <Field label="To" htmlFor="report-to"><Input id="report-to" type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setGenerated(false); }} /></Field>
    </div><div className="mt-4 flex flex-wrap gap-2"><Button onClick={generate}>Generate report</Button><Button variant="outline" disabled={!generated || !rows.length} onClick={exportCsv}>Export CSV (Excel-compatible)</Button><Button variant="outline" disabled={!generated || !rows.length} onClick={exportPdf}>Export PDF / Print</Button></div></CardContent></Card>
    {generated && <Card><CardHeader><CardTitle>{type}</CardTitle><p className="text-xs text-muted-foreground">{rows.length} record{rows.length === 1 ? '' : 's'}</p></CardHeader><CardContent><div className="no-print">{rows.length ? <Table columns={columns} rows={rows} pageSize={10} /> : <EmptyState title="No records found" description="Try a wider date range or broader filters." />}</div>{rows.length > 0 && <div className="hidden print:block"><table className="w-full border-collapse text-sm"><thead><tr>{columns.map((column) => <th className="border p-2 text-left" key={column.key}>{column.label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{columns.map((column) => <td className="border p-2" key={column.key}>{row[column.key]}</td>)}</tr>)}</tbody></table></div>}</CardContent></Card>}
  </>;
}

function Metric({ icon: Icon, label, value }) {
  return <Card className="p-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-primary-soft p-2 text-primary"><Icon className="size-4" /></span><div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold tabular-nums">{value}</p></div></div></Card>;
}

function recentMonthlyTrend(titles, projects) {
  const now = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 1);
    const submissions = titles.filter((title) => new Date(title.submittedDate) >= date && new Date(title.submittedDate) < end).length;
    const approvals = projects.filter((project) => new Date(project.approvedDate) >= date && new Date(project.approvedDate) < end).length;
    return { month: date.toLocaleString('en-US', { month: 'short' }), submissions, approvals };
  });
}

function escapeCsv(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}
