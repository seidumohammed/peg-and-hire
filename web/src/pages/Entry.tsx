import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** The frame for pages people see before they are signed in. */
export function Entry({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,34rem)]">
      <div aria-hidden className="pegboard hidden items-start gap-14 p-14 lg:flex">
        {[['DRL-014', '18V hammer drill'], ['SND-003', 'Floor sander']].map(([code, name], i) => (
          <div key={code} className={i ? 'mt-40' : 'mt-14'}>
            <div className="mx-auto size-4 rounded-full bg-ink" />
            <div className="mx-auto h-6 w-0.5 bg-ink" />
            <div className="w-48 rounded-md bg-white px-5 py-4 shadow-md">
              <p className="font-mono text-lg font-medium">{code}</p>
              <p className="text-quiet">{name}</p>
            </div>
          </div>
        ))}
      </div>
      <main className="flex flex-col justify-center bg-white px-6 py-10 sm:px-12">
        <p className="mb-8"><Link to="/" className="inline-flex min-h-11 items-center text-lg font-semibold text-brand">Peg &amp; Hire</Link></p>
        <h1 className="text-3xl font-semibold">{title}</h1>
        {lead && <p className="mt-2 text-quiet">{lead}</p>}
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}
