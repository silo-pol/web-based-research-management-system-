import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useToast } from '@/context/ToastContext';
import {
  ASSESSMENT_STATUS,
  OFFICIAL_ASSESSMENT,
  PROJECT_PHASE,
  PROJECT_STATUS,
  ROLES,
  ROUTES,
  gradeForMark,
  officialRubricFor,
} from '@/data/constants';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';

function studentIds(project) {
  return [...new Set([project.ownerId, ...(project.memberIds ?? [])])];
}

/**
 * Drafts always use the official St. Mary's criteria for the evaluator's
 * role. A previously submitted assessment keeps its stored rubric so old
 * records stay readable exactly as they were submitted.
 */
function createDraft(assessment, students, role) {
  const locked = assessment?.status === ASSESSMENT_STATUS.SUBMITTED;
  const rubric = locked && assessment?.rubric?.length
    ? assessment.rubric.map((criterion) => ({ ...criterion }))
    : officialRubricFor(role);
  return {
    rubric,
    comments: assessment?.comments ?? '',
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
  const official = OFFICIAL_ASSESSMENT[role];
  const assigned = projects.filter((project) => role === ROLES.ADVISOR
    ? project.advisorId === currentUser.id
    : project.examinerId === currentUser.id);
  const pending = assigned.filter((project) => project.status === PROJECT_STATUS.FINAL_SUBMITTED);

  return <>
    <PageHeader
      eyebrow={official ? `St. Mary's University · ${official.formNumber}` : undefined}
      title={role === ROLES.ADVISOR ? 'Advisor assessments' : 'Examiner assessments'}
      description={official
        ? `${official.formTitle}: ${official.criteria.map((c) => `${c.label} (${c.maxMark}%)`).join(' + ')} = ${official.allocation}%. Assess each group member individually; your marks stay separate from the other evaluator's.`
        : 'Assess each student independently.'}
    />
    <div className="space-y-3">
      {assigned.map((project) => {
        const own = evaluations.find((item) => item.projectId === project.id && item.evaluatorId === currentUser.id);
        const counterpartRole = role === ROLES.ADVISOR ? ROLES.EXAMINER : ROLES.ADVISOR;
        const counterpart = evaluations.find((item) => item.projectId === project.id && item.evaluatorRole === counterpartRole);
        const submitted = own?.status === ASSESSMENT_STATUS.SUBMITTED;
        return <Card key={project.id}><CardContent standalone><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div><p className="font-medium">{project.title}</p><p className="mt-1 text-xs text-muted-foreground">{project.department} · {project.phase ?? PROJECT_PHASE.SENIOR_I} · {studentIds(project).length} member(s)</p><p className="mt-2 text-xs text-muted-foreground">Your assessment: {own?.status ?? (project.status === PROJECT_STATUS.FINAL_SUBMITTED ? 'Not started' : project.status)} · Other evaluator: {counterpart?.status ?? 'Not submitted'}</p></div>
          <div className="flex items-center gap-3"><StatusBadge status={submitted ? 'Submitted' : project.status === PROJECT_STATUS.FINAL_SUBMITTED ? 'Assessment in Progress' : project.status} />{(project.status === PROJECT_STATUS.FINAL_SUBMITTED || submitted) && <Link to={ROUTES.assessProject(project.id)}><Button size="sm">{submitted ? 'View assessment' : own ? 'Continue draft' : 'Assess members'}</Button></Link>}</div>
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
  const { users, projects, evaluations, publishedResults, saveAssessment } = useData();
  const toast = useToast();
  const project = projects.find((item) => item.id === projectId);
  const role = currentUser.role;
  const official = OFFICIAL_ASSESSMENT[role];
  const isAssigned = project && ((role === ROLES.ADVISOR && project.advisorId === currentUser.id) || (role === ROLES.EXAMINER && project.examinerId === currentUser.id));
  const own = evaluations.find((item) => item.projectId === projectId && item.evaluatorId === currentUser.id);
  const otherRole = role === ROLES.ADVISOR ? ROLES.EXAMINER : ROLES.ADVISOR;
  const other = evaluations.find((item) => item.projectId === projectId && item.evaluatorRole === otherRole);
  const students = useMemo(() => project ? studentIds(project) : [], [project]);
  const locked = own?.status === ASSESSMENT_STATUS.SUBMITTED;
  const allocation = official?.allocation ?? 50;
  const [draft, setDraft] = useState(() => createDraft(own, students, role));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(createDraft(own, students, role));
    // Reset only when switching project or when the saved assessment changes state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, own?.updatedAt, own?.status]);

  if (!project || !isAssigned || !official) return <EmptyState title="Assessment unavailable" description="This phase is not assigned to your evaluator account." />;
  if (project.status !== PROJECT_STATUS.FINAL_SUBMITTED && !locked) return <EmptyState title="No submission to assess" description="The assigned project phase must be submitted before assessment can begin." />;

  const group = students.map((studentId) => users.find((user) => user.id === studentId)).filter(Boolean);
  const scoreFor = (studentId) => Math.round(draft.rubric.reduce(
    (sum, criterion) => sum + (Number(draft.studentAssessments[studentId]?.marks?.[criterion.id]) || 0),
    0,
  ) * 100) / 100;
  const isStudentComplete = (studentId) => draft.rubric.every((criterion) => {
    const mark = draft.studentAssessments[studentId]?.marks?.[criterion.id];
    return mark !== '' && mark != null && Number.isFinite(Number(mark)) && Number(mark) >= 0 && Number(mark) <= Number(criterion.maxMark);
  });
  const allComplete = group.length > 0 && group.every((student) => isStudentComplete(student.id));
  const resultFor = (studentId) => (publishedResults ?? []).find(
    (result) => result.projectId === project.id && result.studentId === studentId,
  );
  const hasPublished = group.some((student) => resultFor(student.id));

  const updateMark = (studentId, criterion, value) => {
    // Keep the typed value but never let it exceed the official cap.
    let next = value;
    if (value !== '' && Number.isFinite(Number(value))) {
      next = String(Math.min(Math.max(Number(value), 0), Number(criterion.maxMark)));
    }
    setDraft((current) => {
      const assessment = current.studentAssessments[studentId] ?? { marks: {}, feedback: '' };
      return {
        ...current,
        studentAssessments: {
          ...current.studentAssessments,
          [studentId]: { ...assessment, marks: { ...assessment.marks, [criterion.id]: next } },
        },
      };
    });
  };
  const updateFeedback = (studentId, value) => setDraft((current) => ({
    ...current,
    studentAssessments: {
      ...current.studentAssessments,
      [studentId]: { ...current.studentAssessments[studentId], feedback: value },
    },
  }));

  const persist = async (submit) => {
    setBusy(true);
    const result = await saveAssessment({
      projectId,
      rubric: draft.rubric,
      studentAssessments: draft.studentAssessments,
      comments: draft.comments,
    }, currentUser.id, submit);
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    toast.success(submit
      ? (result.published
        ? 'Assessment submitted. Combined individual results are now published.'
        : 'Assessment submitted. Results remain hidden until the other evaluator submits.')
      : 'Assessment draft saved.');
    if (submit) navigate(ROUTES.assessments);
  };

  return <>
    <PageHeader
      eyebrow={`St. Mary's University · ${official.formNumber}`}
      title={official.formTitle}
      description={`${project.phase ?? PROJECT_PHASE.SENIOR_I} · ${project.title}`}
      actions={<StatusBadge status={locked ? 'Submitted' : own?.status ?? 'Assessment in Progress'} />}
    />

    <Card className="mb-5"><CardContent standalone className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium">
          {role === ROLES.ADVISOR ? 'Advisor' : 'Examiner'} grading —{' '}
          {official.criteria.map((c) => `${c.label} (${c.maxMark}%)`).join(' + ')} = Total ({allocation}%)
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Evaluator: {currentUser.name} · Date: {formatDate(own?.submittedAt ?? new Date().toISOString())}
          {' '}· Combined with the {otherRole} assessment, each member's final mark is out of 100% with a letter grade.
        </p>
      </div>
      <p className="text-xs text-muted-foreground">Other evaluator status: {other?.status ?? 'Not submitted'} · Their marks are confidential.</p>
    </CardContent></Card>

    <Card className="mb-5">
      <CardHeader>
        <CardTitle>Member grading</CardTitle>
        <CardDescription>Grade every group member individually, exactly as on the official form. Marks are capped at each criterion maximum.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-semibold">No</th>
                <th scope="col" className="py-2 pr-3 font-semibold">Member&rsquo;s Name</th>
                <th scope="col" className="py-2 pr-3 font-semibold">Id No</th>
                {draft.rubric.map((criterion) => (
                  <th key={criterion.id} scope="col" className="py-2 pr-3 font-semibold">
                    {criterion.label} ({criterion.maxMark}%)
                  </th>
                ))}
                <th scope="col" className="py-2 pr-3 font-semibold">Total ({allocation}%)</th>
                {hasPublished && <th scope="col" className="py-2 pr-3 font-semibold">100%</th>}
                {hasPublished && <th scope="col" className="py-2 font-semibold">Grade</th>}
              </tr>
            </thead>
            <tbody>
              {group.map((student, index) => {
                const result = resultFor(student.id);
                return (
                  <tr key={student.id} className="border-b border-border/60 align-top last:border-0">
                    <td className="py-3 pr-3 text-muted-foreground">{index + 1}</td>
                    <td className="py-3 pr-3">
                      <span className="font-medium">{student.name}</span>
                      {!isStudentComplete(student.id) && !locked && (
                        <span className="mt-0.5 block text-xs text-warning">Needs grading</span>
                      )}
                    </td>
                    <td className="rh-mono py-3 pr-3 text-xs">{student.idNumber || '—'}</td>
                    {draft.rubric.map((criterion) => (
                      <td key={criterion.id} className="py-3 pr-3">
                        <label className="sr-only" htmlFor={`mark-${student.id}-${criterion.id}`}>
                          {criterion.label} mark for {student.name} (0 to {criterion.maxMark})
                        </label>
                        <Input
                          id={`mark-${student.id}-${criterion.id}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          max={criterion.maxMark}
                          step="0.5"
                          className="w-24"
                          value={draft.studentAssessments[student.id]?.marks?.[criterion.id] ?? ''}
                          disabled={locked}
                          onChange={(event) => updateMark(student.id, criterion, event.target.value)}
                        />
                        <span className="mt-1 block text-[11px] text-muted-foreground">/ {criterion.maxMark}</span>
                      </td>
                    ))}
                    <td className="py-3 pr-3">
                      <strong className="rh-mono">{scoreFor(student.id)} / {allocation}</strong>
                    </td>
                    {hasPublished && (
                      <td className="rh-mono py-3 pr-3">{result ? result.finalMark : '—'}</td>
                    )}
                    {hasPublished && (
                      <td className="py-3 font-semibold">{result ? (result.grade ?? gradeForMark(result.finalMark)) : '—'}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!group.length && <p className="text-sm text-danger">This project has no student members to grade.</p>}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {group.map((student) => (
            <Field
              key={student.id}
              label={`Feedback for ${student.name}`}
              htmlFor={`feedback-${student.id}`}
            >
              <Textarea
                id={`feedback-${student.id}`}
                rows={2}
                value={draft.studentAssessments[student.id]?.feedback ?? ''}
                disabled={locked}
                onChange={(event) => updateFeedback(student.id, event.target.value)}
              />
            </Field>
          ))}
        </div>

        <div className="mt-4">
          <Field label="Remark" htmlFor="assessment-remark" hint="Overall remark recorded on the evaluation form.">
            <Textarea
              id="assessment-remark"
              rows={3}
              value={draft.comments}
              disabled={locked}
              onChange={(event) => setDraft((current) => ({ ...current, comments: event.target.value }))}
            />
          </Field>
        </div>
      </CardContent>
    </Card>

    {!locked && (
      <div className="flex flex-wrap items-center justify-end gap-3">
        {!allComplete && <p className="mr-auto text-xs text-muted-foreground">Enter every criterion mark for each member before submitting.</p>}
        <Button variant="outline" loading={busy} onClick={() => persist(false)}>Save draft</Button>
        <Button loading={busy} disabled={busy || !allComplete} onClick={() => persist(true)}>Submit assessment</Button>
      </div>
    )}
    {locked && (
      <p className="rounded-lg bg-success-soft p-3 text-sm text-success">
        Submitted assessments are locked. The other evaluator&rsquo;s submission status is shown above; no marks are exposed.
        {hasPublished ? ' Combined 100% totals and grades are shown in the table.' : ''}
      </p>
    )}
  </>;
}
