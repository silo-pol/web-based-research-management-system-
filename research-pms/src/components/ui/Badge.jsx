import { cn } from '@/lib/cn';
const TONE = { neutral: 'bg-muted text-muted-foreground', primary: 'bg-primary-soft text-primary', accent: 'bg-accent-soft text-accent', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning', danger: 'bg-danger-soft text-danger', info: 'bg-info-soft text-info' };
export function Badge({ tone = 'neutral', dot = false, className, children, ...props }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-current/10 px-2.5 py-0.5 text-xs font-medium', TONE[tone] ?? TONE.neutral, className)} {...props}>{dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}{children}</span>;
}
export { TONE as BADGE_TONES };
export default Badge;
