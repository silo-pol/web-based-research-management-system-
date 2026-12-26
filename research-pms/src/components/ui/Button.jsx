import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

const BASE =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[background-color,box-shadow,transform] duration-150 ease-out select-none disabled:pointer-events-none disabled:opacity-50 active:translate-y-px';

const VARIANTS = {
  primary: 'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_6px_16px_-8px_var(--primary)] hover:bg-primary-strong',
  accent: 'bg-accent text-accent-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_6px_16px_-8px_var(--accent)] hover:brightness-110',
  secondary: 'bg-muted text-foreground hover:bg-surface-2',
  outline: 'glass text-foreground hover:bg-surface',
  ghost: 'text-foreground hover:bg-muted',
  danger: 'bg-danger text-danger-foreground shadow-sm hover:brightness-110',
  link: 'h-auto px-0 text-primary underline-offset-4 hover:underline',
};

// Tap targets are at least 40px on touch widths (execution.md section 7.4).
const SIZES = {
  sm: 'h-10 px-3 text-xs sm:h-9 min-h-10 sm:min-h-9',
  md: 'h-11 px-4 text-sm sm:h-10',
  lg: 'h-11 px-6 text-sm',
  icon: 'size-11 p-0 sm:size-10',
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
