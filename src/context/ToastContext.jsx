import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { uid } from '@/lib/format';

const DEFAULT_DURATION_MS = 4500;
const MAX_VISIBLE = 4;

const TYPE_CONFIG = {
  success: { icon: CircleCheck, accent: 'text-success', bar: 'bg-success' },
  error: { icon: CircleAlert, accent: 'text-danger', bar: 'bg-danger' },
  warning: { icon: TriangleAlert, accent: 'text-warning', bar: 'bg-warning' },
  info: { icon: Info, accent: 'text-info', bar: 'bg-info' },
};

const ToastContext = createContext(null);

function ToastItem({ toast, onDismiss }) {
  const { icon: Icon, accent, bar } = TYPE_CONFIG[toast.type];

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      className="animate-slide-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border border-border bg-surface p-4 pl-5 shadow-lg"
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', bar)} aria-hidden="true" />
      <Icon className={cn('mt-0.5 size-5 shrink-0', accent)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {toast.title && <p className="text-sm font-semibold text-foreground">{toast.title}</p>}
        <p className={cn('text-sm break-words', toast.title ? 'text-muted-foreground' : 'text-foreground')}>
          {toast.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="-m-1 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Provides `useToast()`: toast.success / error / warning / info(message, { title, duration }).
 * Renders its own fixed viewport so pages never mount toast markup themselves.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (type, message, options = {}) => {
      const id = uid('toast');
      const duration = options.duration ?? DEFAULT_DURATION_MS;

      setToasts((current) => [...current.slice(-(MAX_VISIBLE - 1)), { id, type, message, title: options.title }]);

      if (duration > 0) {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), duration),
        );
      }
      return id;
    },
    [dismiss],
  );

  // Clear pending timers when the provider unmounts.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const api = useMemo(
    () => ({
      show,
      dismiss,
      success: (message, options) => show('success', message, options),
      error: (message, options) => show('error', message, options),
      warning: (message, options) => show('warning', message, options),
      info: (message, options) => show('info', message, options),
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-stretch gap-2 p-4 sm:inset-x-auto sm:right-0 sm:w-[26rem]"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider');
  return context;
}
