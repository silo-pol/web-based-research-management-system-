import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

const BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors select-none disabled:pointer-events-none disabled:opacity-50';

const VARIANTS = {
  primary: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
  accent: 'bg-accent text-accent-foreground shadow-sm hover:bg-accent/90',
  secondary: 'bg-muted text-foreground hover:bg-surface-2',
  outline: 'border border-border bg-surface text-foreground hover:bg-surface-2',
  ghost: 'text-foreground hover:bg-muted',
  danger: 'bg-danger text-danger-foreground shadow-sm hover:bg-danger/90',
  link: 'h-auto px-0 text-primary underline-offset-4 hover:underline',
};

// Tap targets are at least 40px on touch widths (execution.md section 7.4).
const SIZES = {
  sm: 'h-10 px-3 text-xs sm:h-9',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-6 text-sm',
  icon: 'size-10 p-0',
};

/**
 * Class names for button styling, so links (<Link>, <a>) can look like buttons.
 *
 * @param {{ variant?: keyof typeof VARIANTS, size?: keyof typeof SIZES, className?: string }} [options]
 * @returns {string}
 */
export function buttonStyles({ variant = 'primary', size = 'md', className } = {}) {
  return cn(BASE, VARIANTS[variant], variant !== 'link' && SIZES[size], className);
}

/**
 * @param {object} props
 * @param {'primary'|'accent'|'secondary'|'outline'|'ghost'|'danger'|'link'} [props.variant]
 * @param {'sm'|'md'|'lg'|'icon'} [props.size] icon buttons must receive an aria-label
 * @param {boolean} [props.loading] shows a spinner, disables the button, sets aria-busy
 * @param {import('react').ElementType} [props.leftIcon]
 * @param {import('react').ElementType} [props.rightIcon]
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  type = 'button',
  className,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonStyles({ variant, size, className })}
      {...props}
    >
      {loading ? (
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        LeftIcon && <LeftIcon className="size-4 shrink-0" aria-hidden="true" />
      )}
      {children}
      {!loading && RightIcon && <RightIcon className="size-4 shrink-0" aria-hidden="true" />}
    </button>
  );
}
