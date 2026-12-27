import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError } from '../api/client';

export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex gap-2 rounded-md bg-late-soft p-3 font-medium text-late">
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      {error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'}
    </p>
  );
}

export const fieldErrors = (error: unknown): Record<string, string> =>
  error instanceof ApiError
    // A name such as "newCustomer.phone" belongs to the phone field.
    ? Object.fromEntries(Object.entries(error.fields ?? {}).map(([name, text]) => [name.split('.').pop()!, text]))
    : {};

export function Loading() {
  return <p role="status" className="py-10 text-quiet">Loading…</p>;
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-line px-6 py-12 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mx-auto mt-2 max-w-md text-quiet">{children}</div>
    </div>
  );
}
