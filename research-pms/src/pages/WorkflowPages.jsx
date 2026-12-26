import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, Archive, ArrowRight, BookOpen, CalendarDays, Check, CheckCircle2, ClipboardCheck, FileText, FolderKanban, MessageSquare, Plus, Search, TriangleAlert, Upload, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { DEPARTMENTS, DOCUMENT_FILE_EXTENSIONS, LIFECYCLE_STAGES, MILESTONES, PROGRESS_STATUS, PROJECT_PHASE, PROJECT_STATUS, PROPOSAL_STATUS, ROLE_HOME, ROLES, ROUTES, TITLE_STATUS, USER_STATUS, gradeForMark } from '@/data/constants';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { StatCard } from '@/components/ui/StatCard';
import { Table } from '@/components/ui/Table';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Tabs } from '@/components/ui/Tabs';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { ProjectCard } from '@/components/domain/ProjectCard';
import { Timeline } from '@/components/domain/Timeline';
import { UserCell } from '@/components/domain/UserCell';
import { FileRow } from '@/components/domain/FileRow';
import { StatusDonut } from '@/components/charts/StatusDonut';
import { TrendLine } from '@/components/charts/TrendLine';
import { WorkloadBar } from '@/components/charts/WorkloadBar';
import { formatDate, formatFileSize } from '@/lib/format';
import { MAX_FILE_SIZE_BYTES, PROPOSAL_FILE_EXTENSIONS } from '@/data/constants';
import { validateUpload } from '@/lib/validators';
import { TitleChecker } from '@/components/ai/TitleChecker';
import { ResearchChatbot } from '@/components/ai/ResearchChatbot';

function useLookups() { const data=useData(); return useMemo(()=>({user:id=>data.users.find(u=>u.id===id),project:id=>data.projects.find(p=>p.id===id),proposal:id=>data.proposals.find(p=>p.id===id)}),[data.users,data.projects,data.proposals]); }
function Dashboard() { const {currentUser}=useAuth(); const {users,projects,titles,proposals,progressReports,evaluations,notifications,auditLogs}=useData(); const own=projects.filter(p=>p.ownerId===currentUser.id||p.memberIds?.includes(currentUser.id)); const supervised=projects.filter(p=>p.advisorId===currentUser.id); const unread=notifications.filter(n=>n.userId===currentUser.id&&!n.isRead).length; const pendingTitles=titles.filter(t=>t.status===TITLE_STATUS.PENDING).length; const pendingProposals=proposals.filter(p=>[PROPOSAL_STATUS.SUBMITTED,PROPOSAL_STATUS.UNDER_REVIEW].includes(p.status)&&(currentUser.role!==ROLES.ADVISOR||supervised.some(x=>x.id===p.projectId))); const pendingReports=progressReports.filter(r=>r.status===PROGRESS_STATUS.SUBMITTED&&(currentUser.role!==ROLES.ADVISOR||supervised.some(x=>x.id===r.projectId))); const counters=currentUser.role===ROLES.STUDENT?[[FolderKanban,'My projects',own.length,'primary'],[ClipboardCheck,'Awaiting review',pendingProposals.length,'warning'],[MessageSquare,'Unread notifications',unread,'accent'],[CalendarDays,'Next deadline',own.some(p=>p.nextReportDue)?'Soon':'—','info']]:currentUser.role===ROLES.ADVISOR?[[FolderKanban,'Assigned projects',supervised.length,'primary'],[BookOpen,'Pending proposals',pendingProposals.length,'warning'],[Activity,'Progress reviews',pendingReports.length,'accent'],[Users,'Advisors',users.filter(u=>u.role===ROLES.ADVISOR).length,'info']]:currentUser.role===ROLES.EXAMINER?[[ClipboardCheck,'Assigned evaluations',projects.filter(p=>p.examinerId===currentUser.id&&p.status===PROJECT_STATUS.FINAL_SUBMITTED).length,'primary'],[Check,'Completed',evaluations.filter(e=>e.evaluatorId===currentUser.id).length,'success'],[FolderKanban,'Assigned projects',projects.filter(p=>p.examinerId===currentUser.id).length,'accent'],[MessageSquare,'Unread notifications',unread,'info']]:currentUser.role===ROLES.ADMIN?[[FolderKanban,'Total projects',projects.length,'primary'],[ClipboardCheck,'Pending titles',pendingTitles,'warning'],[Users,'Active advisors',users.filter(u=>u.role===ROLES.ADVISOR&&u.status===USER_STATUS.ACTIVE).length,'accent'],[Check,'Completion rate',`${projects.length?Math.round(projects.filter(p=>p.status===PROJECT_STATUS.COMPLETED).length/projects.length*100):0}%`,'success']]:[[Users,'System users',users.length,'primary'],[FolderKanban,'Projects',projects.length,'accent'],[Activity,'Audit entries',auditLogs.length,'info'],[MessageSquare,'Unread notifications',unread,'warning']]; const visible=currentUser.role===ROLES.STUDENT?own:currentUser.role===ROLES.ADVISOR?supervised:projects.slice(0,4); const statusData=Object.values(PROJECT_STATUS).map(name=>({name,value:projects.filter(p=>p.status===name).length})).filter(x=>x.value); return <><PageHeader title={`Good day, ${currentUser.name.split(' ')[0]}`} description="Here’s the latest activity across your research workspace." actions={<Link to={ROLE_HOME[currentUser.role]} className="sr-only">Your dashboard</Link>} /><div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{counters.map(([Icon,label,value,tone])=><StatCard key={label} icon={Icon} label={label} value={value} tone={tone} />)}</div><div className="grid gap-5 lg:grid-cols-3"><Card className="lg:col-span-2"><CardHeader action={<Link to={currentUser.role===ROLES.STUDENT?ROUTES.projects:currentUser.role===ROLES.ADVISOR?ROUTES.assignedProjects:ROUTES.allProjects} className="text-xs font-semibold text-primary">View all →</Link>}><CardTitle>{currentUser.role===ROLES.STUDENT?'Your projects':currentUser.role===ROLES.ADVISOR?'Assigned projects':'Recent projects'}</CardTitle></CardHeader><CardContent>{visible.length?<div className="grid gap-3">{visible.slice(0,3).map(p=><ProjectCard key={p.id} project={p} advisor={users.find(u=>u.id===p.advisorId)} />)}</div>:<EmptyState icon={FolderKanban} title="No projects yet" description="Submit a research title to start a project." action={<Link to={ROUTES.submitTitle}><Button>Submit your first title</Button></Link>} />}</CardContent></Card><Card><CardHeader><CardTitle>Project status</CardTitle></CardHeader><CardContent><StatusDonut data={statusData} /><div className="space-y-2">{statusData.map((item,index)=><div key={item.name} className="flex justify-between text-xs"><span>{item.name}</span><span className="tabular-nums">{item.value}</span></div>)}</div></CardContent></Card></div><div className="mt-5 grid gap-5 lg:grid-cols-2"><Card><CardHeader><CardTitle>Quick actions</CardTitle></CardHeader><CardContent className="grid gap-2 sm:grid-cols-2">{(currentUser.role===ROLES.STUDENT?[[ROUTES.submitTitle,'Submit title'],[ROUTES.submitProposal,'Submit proposal'],[ROUTES.progress,'Report progress'],[ROUTES.documents,'Manage documents']]:currentUser.role===ROLES.ADMIN?[[ROUTES.titleReviews,'Review titles'],[ROUTES.advisorAssignment,'Assign advisors'],[ROUTES.reports,'Generate reports']]:currentUser.role===ROLES.ADVISOR?[[ROUTES.pendingProposals,'Review proposals'],[ROUTES.progressReviews,'Review progress']]:currentUser.role===ROLES.EXAMINER?[[ROUTES.evaluations,'Evaluate projects']]:[[ROUTES.users,'Manage users'],[ROUTES.auditLogs,'View audit log']]).map(([to,label])=><Link key={to} to={to} className="flex min-h-10 items-center justify-between rounded-lg border border-border px-3 text-sm hover:bg-surface-2">{label}<ArrowRight className="size-4 text-muted-foreground" /></Link>)}</CardContent></Card><Card><CardHeader><CardTitle>Recent activity</CardTitle></CardHeader><CardContent><div className="space-y-3">{notifications.filter(n=>n.userId===currentUser.id).slice(0,4).map(n=><div key={n.id} className="flex gap-3"><span className="mt-1 size-2 rounded-full bg-primary"/><p className="text-sm text-muted-foreground">{n.message}</p></div>)}{!notifications.some(n=>n.userId===currentUser.id)&&<p className="text-sm text-muted-foreground">No recent activity.</p>}</div></CardContent></Card></div></>; }

function ProjectsPage() { const {currentUser}=useAuth(); const {projects,users}=useData(); const [query,setQuery]=useState(''); const [status,setStatus]=useState('All'); const mine=projects.filter(p=>currentUser.role===ROLES.ADMIN||currentUser.role===ROLES.SYSADMIN||p.ownerId===currentUser.id||p.memberIds?.includes(currentUser.id)||p.advisorId===currentUser.id); const filtered=mine.filter(p=>(status==='All'||p.status===status)&&p.title.toLowerCase().includes(query.toLowerCase())); return <><PageHeader title={currentUser.role===ROLES.STUDENT?'My projects':'Projects'} description="Track project status, advisors and upcoming milestones." actions={<Link to={ROUTES.submitTitle}><Button leftIcon={Plus}>Submit title</Button></Link>} /><div className="mb-5 flex flex-col gap-3 sm:flex-row"><label className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search projects..." className="pl-9" aria-label="Search projects" /></label><Select className="sm:w-56" value={status} onChange={e=>setStatus(e.target.value)}><option>All</option>{Object.values(PROJECT_STATUS).map(s=><option key={s}>{s}</option>)}</Select></div>{filtered.length?<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map(p=><ProjectCard key={p.id} project={p} advisor={users.find(u=>u.id===p.advisorId)} />)}</div>:<Card><EmptyState icon={FolderKanban} title="No matching projects" description="Try a different search or status filter." /></Card>}</>; }

function SubmitTitlePage() {
  const { currentUser } = useAuth();
  const { users, titles, projects, submitTitle } = useData();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ memberIds: [], options: [emptyTitleOption(), emptyTitleOption(), emptyTitleOption()] });
  const [studentIdSearch, setStudentIdSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [submittedPopup, setSubmittedPopup] = useState(null);
  const revisionTitle = titles.find((title) => title.status === TITLE_STATUS.REVISION_REQUIRED
    && (title.submittedBy === currentUser.id || title.memberIds?.includes(currentUser.id)));
  const revisionProject = revisionTitle && projects.find((project) => project.id === revisionTitle.projectId);
  const pending = !revisionTitle && titles.some((title) => title.status === TITLE_STATUS.PENDING
    && (title.submittedBy === currentUser.id || title.memberIds?.includes(currentUser.id)));
  useEffect(() => {
    if (revisionTitle) {
      setForm({
        memberIds: revisionTitle.memberIds ?? [],
        options: [{
          title: revisionTitle.title,
          abstract: revisionTitle.abstract,
          proposal: { summary: '', objectives: '', methodology: '', scope: '', timeline: '', ...revisionTitle.proposal },
        }],
      });
    }
  }, [revisionTitle?.id, revisionTitle?.submittedDate]);
  const students = users.filter((user) => user.role === ROLES.STUDENT && user.status === 'Active' && user.id !== currentUser.id);
  const matchingStudents = studentIdSearch.trim()
    ? students.filter((student) => student.idNumber?.toLowerCase().includes(studentIdSearch.trim().toLowerCase()) && !form.memberIds.includes(student.id))
    : [];
  const updateOption = (index, key, value) => setForm((current) => ({
    ...current,
    options: current.options.map((option, optionIndex) => optionIndex === index ? { ...option, [key]: value } : option),
  }));
  const updateProposal = (index, key, value) => setForm((current) => ({
    ...current,
    options: current.options.map((option, optionIndex) => optionIndex === index
      ? { ...option, proposal: { ...option.proposal, [key]: value } }
      : option),
  }));
  const optionsComplete = (revisionTitle ? form.options.length === 1 : form.options.length >= 3) && form.options.every((option) => (
    option.title.trim().length >= 10 && option.abstract.trim().length >= 50
    && Object.values(option.proposal).every((value) => value.trim().length > 0)
  ));
  const submit = async (event) => {
    event.preventDefault();
    if (pending) { toast.error('Your group already has a title and proposal packet awaiting review.'); return; }
    setBusy(true);
    const submittedTitles = form.options.map((option) => option.title.trim()).filter(Boolean);
    const wasRevision = Boolean(revisionTitle);
    const result = await submitTitle({ ...form, revisionTitleId: revisionTitle?.id }, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    const message = wasRevision
      ? 'Your revised title and proposal have been submitted and sent to the department administrator for review.'
      : `Your ${submittedTitles.length} title and proposal options have been submitted and sent to the department administrator for review.`;
    toast.success(wasRevision ? 'Revised title and proposal submitted for department review.' : 'Title and proposal options submitted for department review.');
    setSubmittedPopup({
      isRevision: wasRevision,
      message,
      titles: submittedTitles,
    });
  };
  const closeSubmittedPopup = () => {
    setSubmittedPopup(null);
    navigate(ROUTES.projects);
  };
  return <>
    <PageHeader title="Submit Title and Proposal" description="Submit at least three title and proposal options for your group. The department administrator will approve one option, request adjustments, or reject all options." />
    <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
      <Card><CardContent standalone><form onSubmit={submit} className="space-y-5">
        <Field label="Add group members by student ID number" htmlFor="title-member-search" hint="A group includes the group leader and at least one other student. Enter all or part of an ID number, then select a match.">
          <Input id="title-member-search" value={studentIdSearch} onChange={(event) => setStudentIdSearch(event.target.value)} placeholder="Search student ID number" autoComplete="off" />
        </Field>
        {studentIdSearch.trim() && <div className="max-h-48 overflow-y-auto rounded-lg border border-border">{matchingStudents.length ? matchingStudents.map((student) => <button key={student.id} type="button" className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-muted" onClick={() => { setForm((current) => ({ ...current, memberIds: [...current.memberIds, student.id] })); setStudentIdSearch(''); }}><span className="text-sm font-medium">{student.idNumber || 'No ID number'}</span><span className="text-sm text-muted-foreground">{student.name} · {student.department}</span></button>) : <p className="px-3 py-2 text-sm text-muted-foreground">No active students found with that ID number.</p>}</div>}
        {form.memberIds.length > 0 && <div className="space-y-2"><p className="text-sm font-medium">Selected group members</p>{form.memberIds.map((id) => { const student = users.find((user) => user.id === id); return student ? <div key={id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"><span className="text-sm">{student.idNumber ? `${student.idNumber} · ` : ''}{student.name}</span><button type="button" className="text-xs font-medium text-danger hover:underline" onClick={() => setForm((current) => ({ ...current, memberIds: current.memberIds.filter((memberId) => memberId !== id) }))} aria-label={`Remove ${student.name} from group`}>Remove</button></div> : null; })}</div>}
        {revisionTitle && <div className="rounded-lg bg-warning-soft p-3 text-sm text-warning"><p className="font-semibold">Adjustments requested for {revisionTitle.title}</p><p className="mt-1">{revisionTitle.adjustmentNote}</p>{revisionProject?.advisorId && <p className="mt-1">Advisor: {users.find((user) => user.id === revisionProject.advisorId)?.name}</p>}</div>}
        {form.options.map((option, index) => <Card key={index}><CardHeader><CardTitle>{revisionTitle ? 'Revised title and proposal' : `Option ${index + 1}`}</CardTitle></CardHeader><CardContent className="space-y-4">
          <Field label="Proposed title" htmlFor={`title-option-${index}`} hint="Use a specific, researchable title." required><Input id={`title-option-${index}`} required minLength={10} maxLength={255} value={option.title} onChange={(event) => updateOption(index, 'title', event.target.value)} /></Field>
          <Field label="Abstract" htmlFor={`abstract-option-${index}`} hint="At least 50 characters." required><Textarea id={`abstract-option-${index}`} required minLength={50} rows={4} value={option.abstract} onChange={(event) => updateOption(index, 'abstract', event.target.value)} /></Field>
          <TitleChecker titleText={option.title} abstractText={option.abstract} onSuggest={(suggested) => updateOption(index, 'title', suggested)} />
          <Field label="Proposal summary" htmlFor={`summary-option-${index}`} required><Textarea id={`summary-option-${index}`} required rows={3} value={option.proposal.summary} onChange={(event) => updateProposal(index, 'summary', event.target.value)} /></Field>
          <div className="grid gap-4 md:grid-cols-2">{[['objectives', 'Objectives'], ['methodology', 'Methodology'], ['scope', 'Scope'], ['timeline', 'Timeline']].map(([key, label]) => <Field key={key} label={label} htmlFor={`${key}-option-${index}`} required><Textarea id={`${key}-option-${index}`} required rows={3} value={option.proposal[key]} onChange={(event) => updateProposal(index, key, event.target.value)} /></Field>)}</div>
        </CardContent></Card>)}
        {!revisionTitle && <Button type="button" variant="outline" onClick={() => setForm((current) => ({ ...current, options: [...current.options, emptyTitleOption()] }))}>Add another title option</Button>}
        {pending && <p role="alert" className="text-sm text-warning">Your group already has a pending title and proposal packet.</p>}
        <Button type="submit" loading={busy} disabled={pending || !optionsComplete || (!revisionTitle && !form.memberIds.length)}>{revisionTitle ? 'Resubmit title and proposal' : 'Submit title and proposals'}</Button>
      </form></CardContent></Card>
      <Card><CardHeader><CardTitle>Review process</CardTitle></CardHeader><CardContent><Timeline items={[{ label: 'Submit at least three options', description: 'Each option includes its title, abstract, and proposal.' }, { label: 'Department decision', description: 'The administrator rejects all options or selects one for approval or adjustment.' }, { label: 'Advisor and project work', description: 'Required adjustments are passed to the advisor; the approved title and proposal cover Senior I and Senior II.' }]} current={0} /></CardContent></Card>
    </div>
    <Modal
      open={Boolean(submittedPopup)}
      onClose={closeSubmittedPopup}
      title={submittedPopup?.isRevision ? 'Revised Title and Proposal Submitted' : 'Title and Proposal Submitted'}
      description="Your submission has been sent to the department administrator."
      size="sm"
      footer={<Button onClick={closeSubmittedPopup}>OK · Go to My Projects</Button>}
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-lg border border-success/30 bg-success-soft p-3 text-success">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <p className="text-sm font-medium">{submittedPopup?.message}</p>
        </div>
        {submittedPopup?.titles?.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground">Submitted options</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
              {submittedPopup.titles.map((titleText, index) => (
                <li key={`${titleText}-${index}`}>{titleText}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
    <ResearchChatbot />
  </>;
}

function emptyTitleOption() {
  return { title: '', abstract: '', proposal: { summary: '', objectives: '', methodology: '', scope: '', timeline: '' } };
}

export function ProgressTrackingPage() {
  const { currentUser } = useAuth();
  const { projects, proposals, progressReports, documents, users, addDocument, submitProgressReport } = useData();
  const toast = useToast();
  const eligible = projects.filter((project) => (project.ownerId === currentUser.id || project.memberIds?.includes(currentUser.id))
    && Boolean(project.advisorId)
    && [PROJECT_STATUS.APPROVED, PROJECT_STATUS.IN_PROGRESS].includes(project.status)
    && proposals.some((proposal) => proposal.projectId === project.id && proposal.status === PROPOSAL_STATUS.APPROVED));
  const [projectId, setProjectId] = useState(eligible[0]?.id ?? '');
  const [form, setForm] = useState({ milestone: MILESTONES[0].label, content: '', challenges: '', nextSteps: '' });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const history = progressReports.filter((report) => report.projectId === projectId)
    .sort((a, b) => new Date(b.reportDate) - new Date(a.reportDate));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    let documentId = null;
    if (file) {
      const upload = await addDocument({ projectId, file, documentType: 'Progress report attachment' }, currentUser.id);
      if (!upload.ok) { setBusy(false); toast.error(upload.error); return; }
      documentId = upload.data.id;
    }
    const result = await submitProgressReport({ ...form, projectId, documentId }, currentUser.id);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success('Progress report submitted to your advisor.');
    setForm({ milestone: MILESTONES[0].label, content: '', challenges: '', nextSteps: '' });
    setFile(null);
  };

  return <>
    <PageHeader title="Progress tracking" description="Submit as many progress updates as needed, attach working files, and continue the feedback cycle with your advisor." />
    {!eligible.length ? <Card><EmptyState icon={Activity} title="No project ready for progress reports" description="An approved title and proposal and an assigned advisor are required before progress updates can be submitted." /></Card> : <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>New progress report</CardTitle></CardHeader><CardContent><form className="space-y-4" onSubmit={submit}>
        <Field label="Project phase" htmlFor="progress-project"><Select id="progress-project" value={projectId} onChange={(event) => setProjectId(event.target.value)}>{eligible.map((project) => <option key={project.id} value={project.id}>{project.phase ?? PROJECT_PHASE.SENIOR_I} · {project.title}</option>)}</Select></Field>
        <Field label="Milestone or work area" htmlFor="progress-milestone"><Select id="progress-milestone" value={form.milestone} onChange={(event) => setForm({ ...form, milestone: event.target.value })}>{MILESTONES.map((milestone) => <option key={milestone.id} value={milestone.label}>{milestone.label}</option>)}</Select></Field>
        <Field label="Progress update" htmlFor="report-content" hint="Describe completed work, questions, or issues for your advisor." required><Textarea id="report-content" rows={5} required value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} /></Field>
        <Field label="Challenges" htmlFor="challenges"><Textarea id="challenges" rows={2} value={form.challenges} onChange={(event) => setForm({ ...form, challenges: event.target.value })} /></Field>
        <Field label="Next steps" htmlFor="next-steps"><Textarea id="next-steps" rows={2} value={form.nextSteps} onChange={(event) => setForm({ ...form, nextSteps: event.target.value })} /></Field>
        <Field label="Attach working file" htmlFor="progress-file" hint="Optional; file metadata is recorded, but uploaded bytes are not persisted in this prototype."><Input id="progress-file" type="file" accept={DOCUMENT_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')} onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></Field>
        <Button type="submit" loading={busy} disabled={!projectId || !form.content.trim()}>Submit report</Button>
      </form></CardContent></Card>
      <Card><CardHeader><CardTitle>Report history</CardTitle></CardHeader><CardContent>{history.length ? <div className="space-y-4">{history.map((report) => {
        const attachment = documents.find((document) => document.id === report.documentId);
        return <article key={report.id} className="border-l-2 border-primary pl-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{report.milestone}</h3><StatusBadge status={report.status} /></div>
          <p className="mt-1 text-xs text-muted-foreground">{formatDate(report.reportDate)}{report.late ? ' · Late' : ''}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{report.content}</p>
          {attachment && <p className="mt-2 text-xs text-primary">{attachment.name} · {formatFileSize(attachment.fileSize)}</p>}
          {report.reviewNote && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-info-soft p-3 text-sm text-info">{report.reviewNote} · {users.find((user) => user.id === report.reviewedBy)?.name}</p>}
        </article>;
      })}</div> : <EmptyState icon={Activity} title="No progress reports yet" description="Your submitted updates and advisor feedback will appear here." />}</CardContent></Card>
    </div>}
  </>;
}

function DocumentsPage() { const {currentUser}=useAuth(); const {projects,documents,users,addDocument,deleteDocument}=useData(); const toast=useToast(); const mine=projects.filter(p=>p.ownerId===currentUser.id||p.memberIds?.includes(currentUser.id)); const [projectId,setProjectId]=useState(mine[0]?.id??''); const docs=documents.filter(d=>mine.some(p=>p.id===d.projectId)); const upload=async(e)=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(file.size>MAX_FILE_SIZE_BYTES){toast.error('Maximum file size is 50 MB.');return;}const result=await addDocument({projectId,file},currentUser.id);if(result.ok)toast.success('Document uploaded.');else toast.error(result.error);};const download=(doc)=>{const blob=new Blob([`ResearchHub demo document: ${doc.name}`],{type:'text/plain'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=doc.name;a.click();URL.revokeObjectURL(url);toast.info('Downloaded a demo placeholder; actual files are not stored in this frontend.');}; return <><PageHeader title="Documents" description="Project files are access-scoped and limited to 50 MB." actions={<label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"><Upload className="size-4"/>Upload file<input type="file" className="sr-only" accept=".pdf,.doc,.docx,.txt,.zip,.rar" onChange={upload}/></label>}/><div className="mb-4 max-w-sm"><Field label="Project" htmlFor="docs-project"><Select id="docs-project" value={projectId} onChange={e=>setProjectId(e.target.value)}>{mine.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field></div><Card><CardContent>{docs.length?docs.filter(d=>d.projectId===projectId).map(d=><FileRow key={d.id} document={d} uploader={users.find(u=>u.id===d.uploadedBy)} onDownload={()=>download(d)} onDelete={d.uploadedBy===currentUser.id?async()=>{const r=await deleteDocument(d.id,currentUser.id);r.ok?toast.success('Document deleted.'):toast.error(r.error);}:undefined}/>):<EmptyState icon={FileText} title="No documents found" description="Upload a PDF, Word document, text file or archive." />}</CardContent></Card></>; }

export { ProjectsPage, SubmitTitlePage, DocumentsPage };

export function StudentDashboard() {
  const { currentUser } = useAuth();
  const { projects, users, proposals, progressReports, notifications, messages, publishedResults } = useData();
  const own = projects.filter((project) => project.ownerId === currentUser.id || project.memberIds?.includes(currentUser.id));
  const groups = new Map();
  own.forEach((project) => {
    const key = project.seniorProjectId ?? project.id;
    groups.set(key, [...(groups.get(key) ?? []), project]);
  });
  /* The active phase drives the workspace header, metrics and stepper.
     Prefer a phase that is actually under way over the Senior II draft. */
  const active = own.find((project) => project.status === PROJECT_STATUS.IN_PROGRESS)
    ?? own.find((project) => project.status !== PROJECT_STATUS.DRAFT)
    ?? own[0];
  const advisor = users.find((user) => user.id === active?.advisorId);
  const groupMembers = active
    ? [active.leadId ?? active.ownerId, ...(active.memberIds ?? [])]
      .filter((id, index, list) => id && list.indexOf(id) === index)
      .map((id) => users.find((user) => user.id === id))
      .filter(Boolean)
    : [];
  const ownReports = progressReports
    .filter((report) => own.some((project) => project.id === report.projectId))
    .sort((a, b) => new Date(b.reportDate) - new Date(a.reportDate));
  const milestonesDone = active ? MILESTONES.filter((milestone) => (active.progress ?? 0) >= milestone.progress).length : 0;
  const daysToEnd = active?.endDate
    ? Math.ceil((new Date(active.endDate) - new Date()) / 86400000)
    : null;
  const overdueDays = active?.nextReportDue && new Date(active.nextReportDue) < new Date()
    ? Math.max(1, Math.ceil((new Date() - new Date(active.nextReportDue)) / 86400000))
    : 0;
  const approvedProposal = active
    ? proposals.filter((proposal) => proposal.projectId === active.id && proposal.status === PROPOSAL_STATUS.APPROVED)
      .sort((a, b) => (b.version ?? 0) - (a.version ?? 0))[0]
    : null;
  const steps = active ? [
    { label: 'Title Approved', done: Boolean(active.approvedDate), detail: active.approvedDate ? formatDate(active.approvedDate) : 'Awaiting department review' },
    { label: 'Advisor Assigned', done: Boolean(active.advisorId), detail: advisor?.name ?? 'Not assigned yet' },
    { label: approvedProposal ? `Proposal v${approvedProposal.version ?? 1} Approved` : 'Proposal Approved', done: Boolean(approvedProposal), detail: approvedProposal?.reviewedDate ? formatDate(approvedProposal.reviewedDate) : 'Awaiting advisor review' },
    { label: 'Development Active', done: [PROJECT_STATUS.IN_PROGRESS, PROJECT_STATUS.FINAL_SUBMITTED, PROJECT_STATUS.COMPLETED].includes(active.status), detail: `${active.progress ?? 0}% complete` },
    { label: active.status === PROJECT_STATUS.COMPLETED ? 'Evaluation Complete' : 'Evaluation Pending', done: active.status === PROJECT_STATUS.COMPLETED, detail: active.endDate ? `Ends ${formatDate(active.endDate)}` : 'Date not set' },
  ] : [];
  const advisorMessage = [...(messages ?? [])]
    .filter((message) => active && message.projectId === active.id && message.fromId === active.advisorId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
  const myNotifications = notifications
    .filter((notification) => notification.userId === currentUser.id)
    .slice(0, 4);
  const phaseLabel = `${(active?.phase ?? PROJECT_PHASE.SENIOR_I).toUpperCase()} · ${(currentUser.department ?? 'Faculty of Informatics').toUpperCase()}`;

  return <>
    <PageHeader
      eyebrow={phaseLabel}
      title="Research Workspace"
      description={`Good day, ${currentUser.name.split(' ')[0]}. Track your group project, submit work, and review your individual results.`}
      actions={<>
        <Link to={ROUTES.messages}><Button variant="outline" leftIcon={MessageSquare}>Message Advisor</Button></Link>
        <Link to={ROUTES.progress}><Button leftIcon={Upload}>Submit Progress Report</Button></Link>
      </>}
    />

    {overdueDays > 0 && (
      <div role="alert" className="mb-5 flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning-soft/80 p-4 backdrop-blur-sm sm:flex-row sm:items-center">
        <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm text-foreground">
          <strong className="font-display">A progress report is overdue</strong>
          <span className="text-muted-foreground"> — it was due {formatDate(active.nextReportDue)} ({overdueDays} {overdueDays === 1 ? 'day' : 'days'} overdue){advisor ? `, and ${advisor.name} is waiting on it` : ''}.</span>
        </p>
        <Link to={ROUTES.progress} className="shrink-0 text-sm font-semibold text-primary hover:underline">Submit it now</Link>
      </div>
    )}

    {active ? <>
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon={Activity} label="Overall progress" value={`${active.progress ?? 0}%`} delta={active.status} tone="primary" />
        <StatCard icon={ClipboardCheck} label="Milestones reached" value={`${milestonesDone} of ${MILESTONES.length}`} delta={MILESTONES[Math.min(milestonesDone, MILESTONES.length - 1)]?.label} tone="accent" />
        <StatCard icon={FileText} label="Reports submitted" value={ownReports.length} delta={ownReports[0] ? `Latest ${formatDate(ownReports[0].reportDate)}` : 'None yet'} tone="info" />
        <StatCard icon={CalendarDays} label={daysToEnd !== null && daysToEnd < 0 ? 'Phase ended' : 'Days to phase end'} value={daysToEnd === null ? '—' : Math.abs(daysToEnd)} delta={active.endDate ? formatDate(active.endDate) : 'Date not set'} tone="warning" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader action={<Link to={ROUTES.projectDetail(active.id)} className="text-xs font-semibold text-primary hover:underline">Open project</Link>}>
            <p className="rh-mono text-xs text-primary">{active.id.toUpperCase()} · {(active.phase ?? PROJECT_PHASE.SENIOR_I).toUpperCase()}</p>
            <CardTitle className="mt-1.5 text-base leading-snug">{active.title}</CardTitle>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Badge tone={active.phase === PROJECT_PHASE.SENIOR_II ? 'accent' : 'primary'}>{active.phase ?? PROJECT_PHASE.SENIOR_I}</Badge>
              <StatusBadge status={active.status} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-1.5 flex items-baseline justify-between text-xs text-muted-foreground">
              <span>Milestone completion</span>
              <span className="rh-mono text-sm text-foreground">{active.progress ?? 0}%</span>
            </div>
            <ProgressBar value={active.progress} />
            <ol className="mt-6 grid gap-4 sm:grid-cols-5 sm:gap-2">
              {steps.map((step, index) => (
                <li key={step.label} className="relative flex gap-3 sm:flex-col sm:gap-2">
                  {index < steps.length - 1 && <span aria-hidden="true" className="absolute left-[9px] top-6 h-[calc(100%-1rem)] w-px bg-border sm:left-6 sm:top-[9px] sm:h-px sm:w-[calc(100%-1.5rem)]" />}
                  <span className={`z-10 inline-flex size-5 shrink-0 items-center justify-center rounded-full border ${step.done ? 'border-accent bg-accent text-white' : 'border-border bg-surface text-muted-foreground'}`}>
                    {step.done ? <Check className="size-3" aria-hidden="true" /> : <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[13px] leading-snug ${step.done ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{step.label}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">{step.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-6 grid gap-4 border-t border-border/70 pt-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Research group</p>
                <div className="mt-2 space-y-2">
                  {groupMembers.map((member) => (
                    <UserCell key={member.id} user={member} secondary={member.id === (active.leadId ?? active.ownerId) ? `Group lead${member.idNumber ? ` · ${member.idNumber}` : ''}` : member.idNumber ?? member.department} />
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">Advisor</p>
                <div className="mt-2">
                  {advisor
                    ? <UserCell user={advisor} secondary={advisor.department} />
                    : <p className="text-sm text-muted-foreground">Not assigned yet</p>}
                </div>
                {advisorMessage && (
                  <blockquote className="mt-3 border-l-2 border-primary/50 pl-3 text-sm leading-relaxed text-muted-foreground">
                    “{advisorMessage.body}”
                    <span className="rh-mono mt-1 block text-xs">{formatDate(advisorMessage.createdAt)}</span>
                  </blockquote>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader action={<Link to={ROUTES.progress} className="text-xs font-semibold text-primary hover:underline">All reports</Link>}>
              <CardTitle>Recent progress reports</CardTitle>
            </CardHeader>
            <CardContent>
              {ownReports.length ? (
                <ul className="divide-y divide-border/70">
                  {ownReports.slice(0, 3).map((report) => (
                    <li key={report.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{report.milestone}</p>
                        <StatusBadge status={report.status} />
                      </div>
                      <p className="rh-mono mt-1 text-xs text-muted-foreground">{formatDate(report.reportDate)}{report.late ? ' · Late' : ''}</p>
                      {report.reviewNote && <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{report.reviewNote}</p>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No progress reports yet. Your first report starts the feedback cycle with your advisor.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader action={<Link to={ROUTES.notifications} className="text-xs font-semibold text-primary hover:underline">View all</Link>}>
              <CardTitle>Notifications</CardTitle>
            </CardHeader>
            <CardContent>
              {myNotifications.length ? (
                <ul className="space-y-3">
                  {myNotifications.map((notification) => (
                    <li key={notification.id} className="flex gap-2.5 text-sm leading-relaxed text-muted-foreground">
                      <span className={`mt-[7px] size-1.5 shrink-0 rounded-full ${notification.isRead ? 'bg-border' : 'bg-primary'}`} aria-hidden="true" />
                      <span className="min-w-0">{notification.message}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">Nothing new right now.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardContent standalone>
              <Archive className="size-5 text-primary" aria-hidden="true" />
              <h2 className="mt-3 font-display text-base font-semibold text-foreground">Past Projects Archive</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Completed Senior I and II projects from earlier cohorts — check what has
                already been done before settling on a title.
              </p>
              <Link to={ROUTES.historicalProjects} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline sm:min-h-0">
                Browse the archive <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      {own.length > 1 && (
        <Card className="mt-5">
          <CardHeader action={<Link to={ROUTES.projects} className="text-xs font-semibold text-primary hover:underline">View all</Link>}>
            <CardTitle>My projects</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {own.map((project) => <ProjectCard key={project.id} project={project} advisor={users.find((user) => user.id === project.advisorId)} />)}
            </div>
          </CardContent>
        </Card>
      )}
    </> : (
      <Card className="mb-5">
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Submit at least three title and proposal options as a group to get started."
          action={<Link to={ROUTES.submitTitle}><Button>Submit title and proposal</Button></Link>}
        />
      </Card>
    )}

    <Card className="mt-5">
      <CardHeader><CardTitle>Individual phase results</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {[...groups.entries()].map(([key, phases]) => (
          <section key={key} className="rounded-xl border border-border/80 p-4">
            <h2 className="mb-3 font-display text-sm font-semibold text-foreground">{phases[0]?.title}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {phases.map((phase) => {
                const result = publishedResults?.find((item) => item.projectId === phase.id && item.studentId === currentUser.id);
                return (
                  <div key={phase.id} className="rounded-lg bg-surface-2/70 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{phase.phase ?? PROJECT_PHASE.SENIOR_I}</span>
                      {result ? <strong className="rh-mono font-medium">{result.finalMark}/100 · {result.grade ?? gradeForMark(result.finalMark)}</strong> : <StatusBadge status={phase.status === PROJECT_STATUS.FINAL_SUBMITTED ? 'Assessment in Progress' : phase.status} />}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{result ? 'Published combined advisor and examiner mark' : 'Your individual result appears after both evaluators submit.'}</p>
                    {result && <Link className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-primary hover:underline sm:min-h-0" to={ROUTES.projectDetail(phase.id)}>View feedback and result details</Link>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {!groups.size && <EmptyState title="No results yet" description="Your Senior I and Senior II phase results will be listed here." />}
      </CardContent>
    </Card>
    <ResearchChatbot />
  </>;
}
