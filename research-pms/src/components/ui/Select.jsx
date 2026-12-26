import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
export const Select = forwardRef(function Select({ className, children, ...props }, ref) {
  return <span className="relative block"><select ref={ref} className={cn('h-11 w-full sm:h-10 appearance-none rounded-lg border border-border bg-surface/80 shadow-[inset_0_1px_2px_rgb(15_34_51/0.05)] backdrop-blur-sm px-3 pr-9 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60', className)} {...props}>{children}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /></span>;
});
export default Select;
