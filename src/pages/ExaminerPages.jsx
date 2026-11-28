import { Link } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { ASSESSMENT_STATUS, PROJECT_PHASE, PROJECT_STATUS, ROUTES } from '@/data/constants';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/domain/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatCard } from '@/components/ui/StatCard';

export function ExaminerDashboard() {
  const { currentUser } = useAuth();
  const { projects, evaluations } = useData();
  const assigned = projects.filter((project) => project.examinerId === currentUser.id);
  const pending = assigned.filter((project) => project.status === PROJECT_STATUS.FINAL_SUBMITTED
    && !evaluations.some((item) => item.projectId === project.id && item.evaluatorId === currentUser.id && item.status === ASSESSMENT_STATUS.SUBMITTED));
  const completed = evaluations.filter((item) => item.evaluatorId === currentUser.id && item.status === ASSESSMENT_STATUS.SUBMITTED);
  return <>
    <PageHeader title="Examiner dashboard" description="Review assigned Senior I and Senior II phases and submit independent individual assessments." actions={<Link to={ROUTES.assessments}><Button variant="outline">All assessments</Button></Link>} />
    <div className="mb-5 grid gap-4 sm:grid-cols-3">
      <StatCard label="Awaiting assessment" value={pending.length} tone="warning" icon={ClipboardCheck} />
      <StatCard label="Completed assessments" value={completed.length} tone="success" icon={ClipboardCheck} />
      <StatCard label="Assigned phases" value={assigned.length} tone="primary" icon={ClipboardCheck} />
    </div>
    <Card><CardHeader><CardTitle>Assessment queue</CardTitle></CardHeader><CardContent className="space-y-3">
      {pending.slice(0, 6).map((project) => <div key={project.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"><div><p className="text-sm font-medium">{project.title}</p><p className="mt-1 text-xs text-muted-foreground">{project.phase ?? PROJECT_PHASE.SENIOR_I} · {project.memberIds.length + 1} individual students</p></div><div className="flex items-center gap-3"><StatusBadge status={project.status} /><Link to={ROUTES.assessProject(project.id)}><Button size="sm">Assess</Button></Link></div></div>)}
      {!pending.length && <EmptyState icon={ClipboardCheck} title="No assessments pending" description="Submitted assigned project phases will appear here." />}
    </CardContent></Card>
    <p className="mt-4 text-xs text-muted-foreground">The other evaluator’s marks remain confidential. Student results are published only after both assessments are submitted.</p>
  </>;
}
