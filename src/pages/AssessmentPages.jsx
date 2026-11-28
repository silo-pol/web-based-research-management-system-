import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardCheck, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import { ASSESSMENT_STATUS, PROJECT_PHASE, PROJECT_STATUS, ROLES, ROUTES } from '@/data/constants';
import { uid } from '@/lib/format';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';

const initialRubric = () => [
  { id: uid('criterion'), label: 'Research problem and objectives', maxMark: 15, description: '' },
  { id: uid('criterion'), label: 'Methodology and design', maxMark: 15, description: '' },
  { id: uid('criterion'), label: 'Implementation and analysis', maxMark: 10, description: '' },
  { id: uid('criterion'), label: 'Documentation and defense', maxMark: 10, description: '' },
];

function studentIds(project) {
  return [...new Set([project.ownerId, ...(project.memberIds ?? [])])];
}

function createDraft(assessment, students, fallbackRubric) {
  const rubric = assessment?.rubric ?? fallbackRubric;
  return {
    rubric: rubric.map((criterion) => ({ ...criterion })),
    studentAssessments: Object.fromEntries(students.map((studentId) => {
      const current = assessment?.studentAssessments?.[studentId];
      return [studentId, {
        marks: Object.fromEntries(rubric.map((criterion) => [criterion.id, current?.marks?.[criterion.id] ?? ''])),
        feedback: current?.feedback ?? '',
      }];
    })),
  };
}

export function AssessmentQueuePage() {
  const { currentUser } = useAuth();
  const { projects, evaluations } = useData();
  const role = currentUser.role;
  const assigned = projects.filter((project) => role === ROLES.SUPERVISOR
    ? project.supervisorId === currentUser.id
    : project.examinerId === currentUser.id);
  const pending = assigned.filter((project) => project.status === PROJECT_STATUS.FINAL_SUBMITTED);

  return <>
    <PageHeader title={role === ROLES.SUPERVISOR ? 'Supervisor assessments' : 'Examiner assessments'} description="Assess each student independently. Your marks and feedback remain separate from the other evaluator's assessment." />
    <div className="space-y-3">
      {assigned.map((project) => {
        const own = evaluations.find((item) => item.projectId === project.id && item.evaluatorId === currentUser.id);
        const counterpartRole = role === ROLES.SUPERVISOR ? ROLES.EXAMINER : ROLES.SUPERVISOR;
        const counterpart = evaluations.find((item) => item.projectId === project.id && item.evaluatorRole === counterpartRole);
        const submitted = own?.status === ASSESSMENT_STATUS.SUBMITTED;
        return <Card key={project.id}><CardContent standalone><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div><p className="font-medium">{project.title}</p><p className="mt-1 text-xs text-muted-foreground">{project.department} · {project.phase ?? PROJECT_PHASE.SENIOR_I} · {studentIds(project).length} student(s)</p><p className="mt-2 text-xs text-muted-foreground">Your assessment: {own?.status ?? (project.status === PROJECT_STATUS.FINAL_SUBMITTED ? 'Not started' : project.status)} · Other evaluator: {counterpart?.status ?? 'Not submitted'}</p></div>
          <div className="flex items-center gap-3"><StatusBadge status={submitted ? 'Submitted' : project.status === PROJECT_STATUS.FINAL_SUBMITTED ? 'Assessment in Progress' : project.status} />{(project.status === PROJECT_STATUS.FINAL_SUBMITTED || submitted) && <Link to={ROUTES.assessProject(project.id)}><Button size="sm">{submitted ? 'View assessment' : own ? 'Continue draft' : 'Assess students'}</Button></Link>}</div>
        </div></CardContent></Card>;
      })}
      {!assigned.length && <Card><EmptyState icon={ClipboardCheck} title="No assigned project phases" description="Project phases assigned to you will appear here." /></Card>}
      {assigned.length > 0 && !pending.length && <p className="text-sm text-muted-foreground">There are no submitted phases awaiting assessment.</p>}
    </div>
  </>;
}

export function AssessmentPage() {
  const params = useParams();
  const projectId = params.projectId ?? params['*']?.split('/').at(-1);
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { users, projects, evaluations, settings, saveAssessment } = useData();
  const toast = useToast();
  const project = projects.find((item) => item.id === projectId);
  const role = currentUser.role;
  const isAssigned = project && ((role === ROLES.SUPERVISOR && project.supervisorId === currentUser.id) || (role === ROLES.EXAMINER && project.examinerId === currentUser.id));
  const own = evaluations.find((item) => item.projectId === projectId && item.evaluatorId === currentUser.id);
  const otherRole = role === ROLES.SUPERVISOR ? ROLES.EXAMINER : ROLES.SUPERVISOR;
  const other = evaluations.find((item) => item.projectId === projectId && item.evaluatorRole === otherRole);
  const students = useMemo(() => project ? studentIds(project) : [], [project]);
  const locked = own?.status === ASSESSMENT_STATUS.SUBMITTED;
  const allocation = Number(settings?.gradingWeights?.[role] ?? 50);
  const [draft, setDraft] = useState(() => createDraft(own, students, initialRubric()));
  const [selectedStudentId, setSelectedStudentId] = useState(students[0] ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(createDraft(own, students, initialRubric()));
  }, [projectId, own?.updatedAt, own?.status]);
  useEffect(() => {
    if (!students.includes(selectedStudentId)) setSelectedStudentId(students[0] ?? '');
  }, [students, selectedStudentId]);

  if (!project || !isAssigned) return <EmptyState title="Assessment unavailable" description="This phase is not assigned to your evaluator account." />;
  if (project.status !== PROJECT_STATUS.FINAL_SUBMITTED && !locked) return <EmptyState title="No submission to assess" description="The assigned project phase must be submitted before assessment can begin." />;

  const totalMaximum = draft.rubric.reduce((sum, criterion) => sum + (Number(criterion.maxMark) || 0), 0);
  const changeCriterion = (criterionId, key, value) => setDraft((current) => ({
    ...current,
    rubric: current.rubric.map((criterion) => criterion.id === criterionId ? { ...criterion, [key]: value } : criterion),
  }));
  const updateStudent = (studentId, key, value) => setDraft((current) => ({
    ...current,
    studentAssessments: {
      ...current.studentAssessments,
      [studentId]: { ...current.studentAssessments[studentId], [key]: value },
    },
  }));
  const updateMark = (studentId, criterionId, value) => setDraft((current) => {
    const assessment = current.studentAssessments[studentId] ?? { marks: {}, feedback: '' };
    return {
      ...current,
      studentAssessments: {
        ...current.studentAssessments,
        [studentId]: { ...assessment, marks: { ...assessment.marks, [criterionId]: value } },
      },
    };
  });
  const addCriterion = () => setDraft((current) => ({
    ...current,
    rubric: [...current.rubric, { id: uid('criterion'), label: '', maxMark: '', description: '' }],
  }));
  const removeCriterion = (criterionId) => setDraft((current) => ({
    ...current,
    rubric: current.rubric.filter((criterion) => criterion.id !== criterionId),
    studentAssessments: Object.fromEntries(Object.entries(current.studentAssessments).map(([studentId, value]) => {
      const marks = { ...value.marks };
      delete marks[criterionId];
      return [studentId, { ...value, marks }];
    })),
  }));
  const persist = async (submit) => {
    setBusy(true);
    const result = await saveAssessment({ projectId, rubric: draft.rubric, studentAssessments: draft.studentAssessments }, currentUser.id, submit);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(submit ? (result.published ? 'Assessment submitted. Combined individual results are now published.' : 'Assessment submitted. Results remain hidden until the other evaluator submits.') : 'Assessment draft saved.');
    if (submit) navigate(ROUTES.assessments);
  };

  const group = students.map((studentId) => users.find((user) => user.id === studentId)).filter(Boolean);
  const scoreFor = (studentId) => draft.rubric.reduce((sum, criterion) => sum + (Number(draft.studentAssessments[studentId]?.marks?.[criterion.id]) || 0), 0);
  const isStudentComplete = (studentId) => draft.rubric.length > 0 && draft.rubric.every((criterion) => {
    const mark = draft.studentAssessments[studentId]?.marks?.[criterion.id];
    return mark !== '' && mark != null && Number.isFinite(Number(mark)) && Number(mark) >= 0 && Number(mark) <= Number(criterion.maxMark);
  });

  return <>
    <PageHeader title={`${project.phase ?? PROJECT_PHASE.SENIOR_I} individual assessment`} description={project.title} actions={<StatusBadge status={locked ? 'Submitted' : own?.status ?? 'Assessment in Progress'} />} />
    <Card className="mb-5"><CardContent standalone className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium">{role === ROLES.SUPERVISOR ? 'Supervisor assessment' : 'Examiner assessment'}</p><p className="mt-1 text-xs text-muted-foreground">Maximum allocation: {allocation} marks · Your criteria total: {totalMaximum}/{allocation}</p></div><p className="text-xs text-muted-foreground">Other evaluator status: {other?.status ?? 'Not submitted'} · Their marks are confidential.</p></CardContent></Card>
    <Card className="mb-5"><CardHeader action={!locked && <Button type="button" size="sm" variant="outline" onClick={addCriterion}><Plus className="size-4" />Add criterion</Button>}><CardTitle>Assessment criteria</CardTitle></CardHeader><CardContent className="space-y-3">
      {draft.rubric.map((criterion, index) => <div key={criterion.id} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[minmax(0,2fr)_7rem_minmax(0,2fr)_auto]">
        <Field label={`Criterion ${index + 1}`} htmlFor={`criterion-label-${criterion.id}`}><Input id={`criterion-label-${criterion.id}`} value={criterion.label} disabled={locked} onChange={(event) => changeCriterion(criterion.id, 'label', event.target.value)} /></Field>
        <Field label="Maximum mark" htmlFor={`criterion-max-${criterion.id}`}><Input id={`criterion-max-${criterion.id}`} type="number" min="1" step="1" value={criterion.maxMark} disabled={locked} onChange={(event) => changeCriterion(criterion.id, 'maxMark', event.target.value)} /></Field>
        <Field label="Description or instructions" htmlFor={`criterion-description-${criterion.id}`}><Input id={`criterion-description-${criterion.id}`} value={criterion.description} disabled={locked} onChange={(event) => changeCriterion(criterion.id, 'description', event.target.value)} /></Field>
        {!locked && <Button type="button" variant="ghost" aria-label={`Delete criterion ${index + 1}`} className="self-end" onClick={() => removeCriterion(criterion.id)}><Trash2 className="size-4 text-danger" /></Button>}
      </div>)}
      {!draft.rubric.length && <p className="text-sm text-danger">Add at least one criterion.</p>}
    </CardContent></Card>
    <Card className="mb-4"><CardHeader><CardTitle>Students to assess</CardTitle></CardHeader><CardContent>
      <p className="mb-3 text-sm text-muted-foreground">Select each group member to enter their individual marks and feedback. Every student must be graded before you can submit.</p>
      <Field label="Student" htmlFor="assessment-student">
        <Select id="assessment-student" value={selectedStudentId} onChange={(event) => setSelectedStudentId(event.target.value)}>
          {group.map((student) => <option key={student.id} value={student.id}>{student.name} · {isStudentComplete(student.id) ? `${scoreFor(student.id)}/${totalMaximum}` : 'Needs grading'}</option>)}
        </Select>
      </Field>
    </CardContent></Card>
    {group.filter((student) => student.id === selectedStudentId).map((student) => <Card className="mb-4" key={student.id}><CardHeader><CardTitle>Assessment for {student.name}</CardTitle></CardHeader><CardContent className="space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-3 text-sm"><span>Individual subtotal</span><strong>{scoreFor(student.id)} / {totalMaximum}</strong></div>
      {draft.rubric.map((criterion) => <Field key={criterion.id} label={`${criterion.label || 'Criterion'} (0–${criterion.maxMark || 0})`} htmlFor={`mark-${student.id}-${criterion.id}`} hint={criterion.description}><Input id={`mark-${student.id}-${criterion.id}`} type="number" min="0" max={criterion.maxMark} step="0.5" value={draft.studentAssessments[student.id]?.marks?.[criterion.id] ?? ''} disabled={locked} onChange={(event) => updateMark(student.id, criterion.id, event.target.value)} /></Field>)}
      <Field label="Individual feedback" htmlFor={`feedback-${student.id}`}><Textarea id={`feedback-${student.id}`} rows={3} value={draft.studentAssessments[student.id]?.feedback ?? ''} disabled={locked} onChange={(event) => updateStudent(student.id, 'feedback', event.target.value)} /></Field>
    </CardContent></Card>)}
    {!locked && <div className="flex flex-wrap justify-end gap-3"><Button variant="outline" loading={busy} onClick={() => persist(false)}>Save draft</Button><Button loading={busy} disabled={busy || totalMaximum !== allocation || !group.length || !draft.rubric.length} onClick={() => persist(true)}>Submit assessment</Button></div>}
    {locked && <p className="rounded-lg bg-success-soft p-3 text-sm text-success">Submitted assessments are locked. The other evaluator's submission status is shown above; no marks are exposed.</p>}
    <p className="mt-4 text-xs text-muted-foreground">Prototype limitation: role checks and grade visibility are enforced in the client-side mock state only. Production confidentiality requires server-side authorization and persistent backend storage.</p>
  </>;
}
