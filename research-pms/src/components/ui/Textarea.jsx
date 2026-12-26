import { forwardRef } from 'react';
import { cn } from '@/lib/cn';
export const Textarea = forwardRef(function Textarea({ className, rows = 4, ...props }, ref) {
  return <textarea ref={ref} rows={rows} className={cn('w-full resize-y rounded-lg border border-border bg-surface/80 shadow-[inset_0_1px_2px_rgb(15_34_51/0.05)] backdrop-blur-sm px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60', className)} {...props} />;
});
export default Textarea;
