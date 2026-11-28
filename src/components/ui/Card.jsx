import { cn } from '@/lib/cn';

/** Resting surface: rounded-xl, hairline border, shadow-sm (execution.md section 3.3). */
export function Card({ as: Tag = 'div', className, ...props }) {
  return <Tag className={cn('rounded-xl border border-border bg-surface shadow-sm', className)} {...props} />;
}

/** Title row; `action` renders on the right (e.g. a link or button). */
export function CardHeader({ className, action, children, ...props }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 p-4 sm:p-5', className)} {...props}>
      <div className="min-w-0">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Section title: text-sm font-semibold. Defaults to h2; the page owns the single h1. */
export function CardTitle({ as: Tag = 'h2', className, ...props }) {
  return <Tag className={cn('text-sm font-semibold text-foreground', className)} {...props} />;
}

export function CardDescription({ className, ...props }) {
  return <p className={cn('mt-0.5 text-xs text-muted-foreground', className)} {...props} />;
}

/** Body padding. `standalone` adds top padding when there is no CardHeader. */
export function CardContent({ flush = false, standalone = false, className, ...props }) {
  const padding = flush ? '' : standalone ? 'p-4 sm:p-5' : 'px-4 pb-4 sm:px-5 sm:pb-5';
  return <div className={cn(padding, className)} {...props} />;
}

export function CardFooter({ className, ...props }) {
  return (
    <div
      className={cn('flex items-center gap-3 border-t border-border p-4 sm:px-5', className)}
      {...props}
    />
  );
}
