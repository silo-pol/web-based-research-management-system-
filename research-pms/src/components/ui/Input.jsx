import { forwardRef } from 'react';
import { cn } from '@/lib/cn';
export const Input = forwardRef(function Input({ className, type = 'text', ...props }, ref) {
  return <input ref={ref} type={type} className={cn('h-11 w-full sm:h-10 rounded-lg border border-border bg-surface/80 shadow-[inset_0_1px_2px_rgb(15_34_51/0.05)] backdrop-blur-sm px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60', className)} {...props} />;
});
export default Input;
