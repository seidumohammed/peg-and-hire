import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from './cn';

const box = 'min-h-11 w-full rounded-md border border-field bg-white px-3 aria-invalid:border-late aria-invalid:border-2';

type Common = { label: string; hint?: ReactNode; error?: string };

function Wrap({ id, label, hint, error, children }: Common & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">{label}</label>
      {hint && <p id={`${id}-hint`} className="text-sm text-quiet">{hint}</p>}
      {children}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-late">{error}</p>}
    </div>
  );
}

const described = (id: string, { hint, error }: Common) =>
  [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;

export function Field({ label, hint, error, className, ...rest }: Common & ComponentProps<'input'>) {
  const id = useId();
  return (
    <Wrap {...{ id, label, hint, error }}>
      <input id={id} className={cn(box, className)} aria-invalid={error ? true : undefined}
        aria-describedby={described(id, { label, hint, error })} {...rest} />
    </Wrap>
  );
}

export function TextArea({ label, hint, error, className, ...rest }: Common & ComponentProps<'textarea'>) {
  const id = useId();
  return (
    <Wrap {...{ id, label, hint, error }}>
      <textarea id={id} rows={3} className={cn(box, 'py-2', className)} aria-invalid={error ? true : undefined}
        aria-describedby={described(id, { label, hint, error })} {...rest} />
    </Wrap>
  );
}

export function Select({ label, hint, error, className, children, ...rest }: Common & ComponentProps<'select'>) {
  const id = useId();
  return (
    <Wrap {...{ id, label, hint, error }}>
      <select id={id} className={cn(box, className)} aria-invalid={error ? true : undefined}
        aria-describedby={described(id, { label, hint, error })} {...rest}>{children}</select>
    </Wrap>
  );
}
