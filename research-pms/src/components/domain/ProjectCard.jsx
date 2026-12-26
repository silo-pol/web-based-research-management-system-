import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusBadge } from './StatusBadge';
import { UserCell } from './UserCell';
import { formatDate } from '@/lib/format';
export function ProjectCard({ project, advisor, to }) { return <Card className="transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_var(--glass-sheen),0_18px_36px_-20px_rgb(3_65_96/0.45)]"><CardHeader action={<Link aria-label={`Open ${project.title} — ${project.phase ?? 'Senior I'}`} to={to ?? `/app/projects/${project.id}`} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-primary"><ArrowUpRight className="size-4" /></Link>}><CardTitle className="line-clamp-2 min-h-10">{project.title}</CardTitle><div className="mt-2 flex flex-wrap items-center gap-2"><Badge tone={project.phase === 'Senior II' ? 'accent' : 'primary'}>{project.phase ?? 'Senior I'}</Badge><StatusBadge status={project.status} /></div></CardHeader><CardContent><div className="space-y-4"><p className="line-clamp-2 text-sm text-muted-foreground">{project.description}</p><div><div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Progress</span><span className="rh-mono">{project.progress ?? 0}%</span></div><ProgressBar value={project.progress} /></div><div className="flex items-center justify-between gap-2"><UserCell user={advisor} secondary="Advisor" /><span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><CalendarDays className="size-3.5" /><span className="rh-mono">{formatDate(project.endDate)}</span></span></div></div></CardContent></Card>; }
export default ProjectCard;
