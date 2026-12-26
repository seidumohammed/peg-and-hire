import { CalendarDays, CircleCheck, HandCoins, Lock, Tags, Users } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { useMe } from '../session';
import { Button } from '../ui/button';

const today = [
  { icon: Tags, title: 'List what you hire out', text: 'Add a type once, such as a hammer drill, with its deposit. Then add each one you own, with its own code.' },
  { icon: Users, title: 'Bring in your staff', text: 'Send each person a link. You choose who works at the counter and who works in the workshop.' },
  { icon: Lock, title: 'Keep it private', text: 'Only you and the people you invite can see your shop.' },
];

const next = [
  { icon: CalendarDays, title: 'Bookings', text: 'A calendar of what is free on which days, so one item is never promised twice.' },
  { icon: HandCoins, title: 'Prices and returns', text: 'Day and week rates, deposits, and a list of what is due back.' },
];

const example = [
  { name: '18V hammer drill', codes: ['DRL-001', 'DRL-002', 'DRL-003'] },
  { name: 'Floor sander', codes: ['SND-001', 'SND-002'] },
];

/** What Peg & Hire is, for someone who has never seen it. Says only what works today. */
export function WelcomePage() {
  const me = useMe();
  if (me.data) return <Navigate to="/equipment" replace />;

  return (
    <div className="min-h-dvh bg-white">
      <title>Peg &amp; Hire: for shops that hire out tools and cameras</title>
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <p className="text-lg font-semibold text-brand">Peg &amp; Hire</p>
        <Button asChild kind="quiet" className="px-2"><Link to="/sign-in">Sign in</Link></Button>
      </header>
      <main>
        <section className="pegboard border-y border-line">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-12 lg:grid-cols-2 lg:py-20">
            <div className="rounded-xl bg-white p-6 shadow-md sm:p-8">
              <h1 className="text-3xl font-semibold text-balance sm:text-4xl">Every tool you hire out, in one list</h1>
              <p className="mt-4 text-lg text-quiet">
                Peg &amp; Hire is for small shops that hire out tools or cameras. It replaces the notebook and the
                spreadsheet, so everyone at the counter knows what the shop owns.
              </p>
              <Button asChild className="mt-6 w-full sm:w-auto"><Link to="/sign-up">Set up your shop</Link></Button>
            </div>
            <div role="img" aria-label="Example: a hammer drill with three items, each with its own code, and a floor sander with two."
              className="space-y-6">
              {example.map(({ name, codes }) => (
                <div key={name}>
                  <div className="mx-auto size-4 rounded-full bg-ink" />
                  <div className="mx-auto h-5 w-0.5 bg-ink" />
                  <div className="rounded-md bg-white px-5 py-4 shadow-md">
                    <p className="font-medium">{name}</p>
                    <p className="mt-2 flex flex-wrap gap-2">
                      {codes.map((code) => (
                        <span key={code} className="inline-flex items-center gap-1.5 rounded-full bg-free-soft px-3 py-1 font-mono text-sm font-medium text-free">
                          <CircleCheck className="size-4" /> {code}
                        </span>
                      ))}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <div className="mx-auto max-w-5xl space-y-14 px-4 py-14">
          <section aria-labelledby="today">
            <h2 id="today" className="text-2xl font-semibold">What you can do today</h2>
            <ul className="mt-6 grid gap-8 md:grid-cols-3">
              {today.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <Icon aria-hidden className="size-6 text-brand" />
                  <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-quiet">{text}</p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="next" className="rounded-xl border-2 border-dashed border-line p-6 sm:p-8">
            <h2 id="next" className="text-2xl font-semibold">Coming next</h2>
            <p className="mt-2 text-quiet">You cannot take bookings yet. These parts are being built.</p>
            <ul className="mt-6 grid gap-8 md:grid-cols-2">
              {next.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <Icon aria-hidden className="size-6 text-quiet" />
                  <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-quiet">{text}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
