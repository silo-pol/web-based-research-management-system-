import { cn } from '@/lib/cn';
export function Field({ label, htmlFor, hint, error, required, className, children }) {
  return <div className={cn('space-y-1.5', className)}>{label && <label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">{label}{required && <span className="ml-1 text-danger" aria-hidden="true">*</span>}</label>}{children}{error ? <p id={htmlFor ? `${htmlFor}-error` : undefined} className="text-xs text-danger" role="alert">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}</div>;
}
export default Field;
