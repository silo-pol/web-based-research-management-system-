import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
export function Modal({ open, onClose, title, description, children, footer, size = 'md', overlayClassName = 'z-50' }) {
  const dialog = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const prior = document.activeElement;
    dialog.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
      if (event.key === 'Tab' && dialog.current) {
        const nodes = [...dialog.current.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])')];
        if (!nodes.length) return;
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prior?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' };
  return <div className={`fixed inset-0 ${overlayClassName} flex items-end justify-center bg-slate-950/45 backdrop-blur-sm p-0 sm:items-center sm:p-4`} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby={description ? 'modal-description' : undefined} tabIndex={-1} className={cn('max-h-[90vh] w-full overflow-y-auto glass-strong rounded-t-2xl sm:rounded-2xl', widths[size] ?? widths.md)}>
      <header className="flex items-start justify-between gap-4 border-b border-border p-5">
        <div><h2 id="modal-title" className="font-display text-base font-semibold text-foreground">{title}</h2>{description && <p id="modal-description" className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>
        <button type="button" onClick={onClose} aria-label="Close dialog" className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
      </header>
      <div className="p-5">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-border p-5">{footer}</footer>}
    </section>
  </div>;
}
export default Modal;
