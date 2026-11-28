import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, ArrowRight, ClipboardCheck, FolderKanban, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { ASSESSMENT_STATUS, PROGRESS_STATUS, PROJECT_PHASE, PROJECT_STATUS, PROPOSAL_STATUS, ROLES, ROUTES } from '@/data/constants';
import { formatDate, formatDateTime, formatFileSize } from '@/lib/format';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProjectCard } from '@/components/domain/ProjectCard';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { UserCell } from '@/components/domain/UserCell';
import { StatusDonut } from '@/components/charts/StatusDonut';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';

export function SupervisorDashboard() {
  const { currentUser } = useAuth();
  const { users, projects, progressReports, evaluations } = useData();
  const mine = projects.filter((project) => project.supervisorId === currentUser.id);
  const pendingReports = progressReports.filter((report) => mine.some((project) => project.id === report.projectId) && report.status === PROGRESS_STATUS.SUBMITTED);
  const pendingAssessments = mine.filter((project) => project.status === PROJECT_STATUS.FINAL_SUBMITTED && !evaluations.some((item) => item.projectId === project.id && item.evaluatorId === currentUser.id && item.status === ASSESSMENT_STATUS.SUBMITTED));
  const statusData = Object.values(PROJECT_STATUS).map((name) => ({ name, value: mine.filter((project) => project.status === name).length })).filter((item) => item.value);

  return <>
    <PageHeader title="Supervisor dashboard" description="Review your assigned projects, submissions, and progress reports." />
    <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={FolderKanban} label="Assigned projects" value={mine.length} />
      <Metric icon={Activity} label="Progress reviews" value={pendingReports.length} />
      <Metric icon={Users} label="Capacity" value={`${mine.filter((project) => ![PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CLOSED].includes(project.status)).length} / ${currentUser.capacity ?? '—'}`} />
      <Metric icon={ClipboardCheck} label="Pending individual assessments" value={pendingAssessments.length} />
    </div>
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2"><CardHeader action={<Link to={ROUTES.assignedProjects} className="text-xs font-semibold text-primary">View projects</Link>}><CardTitle>Projects needing attention</CardTitle></CardHeader><CardContent className="space-y-3">
        {pendingReports.slice(0, 3).map((report) => <WorkQueueRow key={report.id} title={mine.find((project) => project.id === report.projectId)?.title ?? 'Project progress report'} subtitle={`${report.milestone} · ${formatDate(report.reportDate)}`} href={ROUTES.progressReviews} action="Review progress" />)}
        {pendingAssessments.slice(0, 3).map((project) => <WorkQueueRow key={project.id} title={project.title} subtitle={`${project.phase ?? PROJECT_PHASE.SENIOR_I} · Individual grades for ${project.memberIds.length + 1} student(s)`} href={ROUTES.assessProject(project.id)} action="Assess students" />)}
        {!pendingReports.length && !pendingAssessments.length && <EmptyState icon={ClipboardCheck} title="Nothing awaiting review" description="New progress reports and project assessments will appear here." />}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Project status</CardTitle></CardHeader><CardContent><StatusDonut data={statusData} /><div className="space-y-2">{statusData.map((item) => <div className="flex justify-between text-xs" key={item.name}><span>{item.name}</span><span className="tabular-nums">{item.value}</span></div>)}</div></CardContent></Card>
    </div>
  </>;
}

export function AssignedProjectsPage() {
  const { currentUser } = useAuth();
  const { projects, users } = useData();
  const mine = projects.filter((project) => project.supervisorId === currentUser.id);
  return <>
    <PageHeader title="Assigned projects" description="Projects you supervise and their current progress." />
    {mine.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{mine.map((project) => <ProjectCard key={project.id} project={project} supervisor={users.find((user) => user.id === project.supervisorId)} />)}</div> : <Card><EmptyState icon={FolderKanban} title="No assigned projects" description="Projects assigned to you will appear here." /></Card>}
  </>;
}

export function PendingProposalsPage() {
  const { currentUser } = useAuth();
  const { projects, proposals, users } = useData();
  const assigned = projects.filter((project) => project.supervisorId === currentUser.id);
  const queue = proposals.filter((proposal) => assigned.some((project) => project.id === proposal.projectId) && [PROPOSAL_STATUS.SUBMITTED, PROPOSAL_STATUS.UNDER_REVIEW].includes(proposal.status));
  return <>
    <PageHeader title="Pending proposals" description="Review proposals submitted to your assigned projects." />
    <Card><CardContent standalone>{queue.length ? <div className="divide-y divide-border">{queue.map((proposal) => {
      const project = assigned.find((item) => item.id === proposal.projectId);
      const author = users.find((user) => user.id === proposal.submittedBy);
      return <div key={proposal.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
        <div className="min-w-0"><p className="font-medium text-foreground">{proposal.title}</p><p className="mt-1 text-xs text-muted-foreground">{project?.title} · Version {proposal.version} · {formatDate(proposal.submittedDate)}</p><div className="mt-2"><UserCell user={author} secondary="Student" /></div></div>
        <div className="flex items-center gap-3"><StatusBadge status={proposal.status} /><Link to={ROUTES.reviewProposal(proposal.id)}><Button size="sm">Review</Button></Link></div>
      </div>;
    })}</div> : <EmptyState icon={ClipboardCheck} title="No pending proposals" description="Submitted proposals for your projects will be listed here." />}</CardContent></Card>
  </>;
}

export function ReviewProposalPage() {
  const params = useParams();
  const proposalId = params.proposalId ?? params['*']?.split('/').at(-1);
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { projects, proposals, documents, feedback, users, reviewProposal } = useData();
  const toast = useToast();
  const proposal = proposals.find((item) => item.id === proposalId);
  const project = proposal && projects.find((item) => item.id === proposal.projectId);
  const attached = proposal?.documentId && documents.find((item) => item.id === proposal.documentId);
  const history = proposals.filter((item) => item.projectId === proposal?.projectId).sort((a, b) => a.version - b.version);
  const priorFeedback = feedback.filter((item) => history.some((version) => version.id === item.proposalId));
  const [decision, setDecision] = useState(PROPOSAL_STATUS.APPROVED);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const canReview = Boolean(proposal && project?.supervisorId === currentUser.id && [PROPOSAL_STATUS.SUBMITTED, PROPOSAL_STATUS.UNDER_REVIEW].includes(proposal.status));

  const submit = async (event) => {
    event.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    const result = await reviewProposal(proposal.id, decision, comment, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success('Proposal decision recorded and student notified.');
    navigate(ROUTES.pendingProposals);
  };

  if (!proposal || !project) return <EmptyState title="Proposal not found" description="This proposal may have been removed or is unavailable." />;
  if (!canReview) return <EmptyState title="Proposal unavailable for review" description="Only the assigned supervisor can review a pending proposal." />;
  return <>
    <PageHeader title="Review proposal" description={`${project.title} · Version ${proposal.version}`} />
    <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
      <div className="space-y-5">
        <Card><CardHeader><CardTitle>Proposal details</CardTitle></CardHeader><CardContent className="space-y-4">
          <Detail label="Title" value={proposal.title} /><Detail label="Summary" value={proposal.summary} /><Detail label="Objectives" value={proposal.objectives} /><Detail label="Methodology" value={proposal.methodology} /><Detail label="Scope" value={proposal.scope} /><Detail label="Timeline" value={proposal.timeline} />
          <div><p className="mb-1 text-xs font-semibold text-muted-foreground">Supporting document</p>{attached ? <p className="text-sm text-foreground">{attached.name} <span className="text-xs text-muted-foreground">(prototype metadata; file bytes are not stored)</span></p> : <p className="text-sm text-muted-foreground">No document attached.</p>}</div>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Version history and feedback</CardTitle></CardHeader><CardContent className="space-y-4">{history.map((item) => <div className="rounded-lg border border-border p-3" key={item.id}><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">Version {item.version} · {formatDate(item.submittedDate)}</p><StatusBadge status={item.status} /></div><p className="mt-2 text-sm text-muted-foreground">{item.summary}</p>{priorFeedback.filter((entry) => entry.proposalId === item.id).map((entry) => <p key={entry.id} className="mt-2 border-l-2 border-primary pl-3 text-sm">{entry.content}</p>)}</div>)}</CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle>Decision</CardTitle></CardHeader><CardContent><form onSubmit={submit} className="space-y-4">
        <Field label="Outcome" htmlFor="proposal-decision"><Select id="proposal-decision" value={decision} onChange={(event) => setDecision(event.target.value)}><option value={PROPOSAL_STATUS.APPROVED}>Approve</option><option value={PROPOSAL_STATUS.REVISION_REQUIRED}>Request revision</option><option value={PROPOSAL_STATUS.REJECTED}>Reject</option></Select></Field>
        <Field label="Feedback" htmlFor="proposal-feedback" hint="Required for every decision."><Textarea id="proposal-feedback" required minLength={5} rows={7} value={comment} onChange={(event) => setComment(event.target.value)} /></Field>
        <Button type="submit" loading={busy} disabled={!comment.trim()}>Submit decision</Button>
      </form></CardContent></Card>
    </div>
  </>;
}

export function ProgressReviewsPage() {
  const { currentUser } = useAuth();
  const { projects, progressReports, documents, users, reviewProgressReport } = useData();
  const toast = useToast();
  const assigned = projects.filter((project) => project.supervisorId === currentUser.id);
  const queue = progressReports.filter((report) => assigned.some((project) => project.id === report.projectId) && report.status === PROGRESS_STATUS.SUBMITTED);
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);

  const decide = async (report, decision) => {
    setBusyId(report.id);
    const result = await reviewProgressReport(report.id, decision, notes[report.id] ?? '', currentUser.id);
    setBusyId(null);
    if (!result.ok) toast.error(result.error);
    else toast.success(`Progress report marked ${decision.toLowerCase()}.`);
  };

  return <>
    <PageHeader title="Progress reviews" description="Review student milestone updates and provide documented feedback." />
    {queue.length ? <div className="space-y-4">{queue.map((report) => {
      const project = assigned.find((item) => item.id === report.projectId);
      const student = users.find((user) => user.id === report.submittedBy);
      const attachment = documents.find((document) => document.id === report.documentId);
      return <Card key={report.id}><CardHeader><div><CardTitle>{project?.title}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{report.milestone} · Submitted {formatDateTime(report.reportDate)}{report.late ? ' · Late' : ''}</p></div><StatusBadge status={report.status} /></CardHeader><CardContent className="space-y-3">
        <UserCell user={student} secondary="Student" />
        <Detail label="Progress update" value={report.content} />
        <div className="grid gap-3 sm:grid-cols-2"><Detail label="Challenges" value={report.challenges || 'None reported'} /><Detail label="Next steps" value={report.nextSteps || 'Not specified'} /></div>
        {attachment && <p className="text-sm text-primary">Attached working file: {attachment.name} · {formatFileSize(attachment.fileSize)} <span className="text-xs text-muted-foreground">(prototype metadata only)</span></p>}
        <Field label="Feedback note" htmlFor={`review-note-${report.id}`} hint="Feedback is required for every progress review."><Textarea id={`review-note-${report.id}`} rows={2} required value={notes[report.id] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [report.id]: event.target.value }))} /></Field>
        <div className="flex flex-wrap gap-2"><Button size="sm" loading={busyId === report.id} disabled={!notes[report.id]?.trim()} onClick={() => decide(report, PROGRESS_STATUS.APPROVED)}>Approve with feedback</Button><Button size="sm" variant="outline" loading={busyId === report.id} disabled={!notes[report.id]?.trim()} onClick={() => decide(report, PROGRESS_STATUS.REVIEWED)}>Mark reviewed with feedback</Button><Button size="sm" variant="outline" loading={busyId === report.id} disabled={!notes[report.id]?.trim()} onClick={() => decide(report, PROGRESS_STATUS.REJECTED)}>Request improvement</Button></div>
      </CardContent></Card>;
    })}</div> : <Card><EmptyState icon={ClipboardCheck} title="No progress reports to review" description="Submitted reports from your assigned projects appear here." /></Card>}
  </>;
}

function Metric({ icon: Icon, label, value }) {
  return <Card className="p-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-primary-soft p-2 text-primary"><Icon className="size-4" /></span><div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold tabular-nums">{value}</p></div></div></Card>;
}

function WorkQueueRow({ title, subtitle, href, action }) {
  return <Link to={href} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 hover:bg-surface-2"><span className="min-w-0"><span className="block truncate text-sm font-medium">{title}</span><span className="block truncate text-xs text-muted-foreground">{subtitle}</span></span><span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">{action}<ArrowRight className="size-3.5" /></span></Link>;
}

function Detail({ label, value }) {
  return <div><p className="mb-1 text-xs font-semibold text-muted-foreground">{label}</p><p className="whitespace-pre-wrap text-sm text-foreground">{value || '—'}</p></div>;
}
