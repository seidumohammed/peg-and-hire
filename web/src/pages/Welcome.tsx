import { CalendarDays, HandCoins, Lock, PackageCheck, Users } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { useMe } from '../session';
import { Button } from '../ui/button';

const today = [
  { icon: CalendarDays, title: 'Book without clashes', text: 'See what is free on which days, then book it in two steps. The same item cannot be booked twice.' },
  { icon: Users, title: 'Work together', text: 'Send each person a link. Everyone at the counter and in the workshop sees the same board.' },
  { icon: Lock, title: 'Keep it private', text: 'Only you and the people you invite can see your shop.' },
];

const next = [
  { icon: HandCoins, title: 'Prices', text: 'Day and week rates, and a bill that explains every charge.' },
  { icon: PackageCheck, title: 'Handing over and returns', text: 'Deposits, payments, and a list of what is due back.' },
];

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Item, then the customer, first column and number of days of each hire. */
const example: [string, [string, number, number][]][] = [
  ['DRL-001', [['Boateng', 1, 3], ['Osei', 5, 2]]],
  ['DRL-002', [['Hill', 3, 2]]],
  ['SND-001', [['Mensah', 2, 5]]],
];

/** What Peg & Hire is, for someone who has never seen it. Says only what works today. */
export function WelcomePage() {
  const me = useMe();
  if (me.data) return <Navigate to="/board" replace />;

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
              <h1 className="text-3xl font-semibold text-balance sm:text-4xl">See what is free. Book it once.</h1>
              <p className="mt-4 text-lg text-quiet">
                Peg &amp; Hire is for small shops that hire out tools or cameras. It replaces the paper diary, so
                everyone at the counter sees what is out, what is booked and what is free.
              </p>
              <Button asChild className="mt-6 w-full sm:w-auto"><Link to="/sign-up">Set up your shop</Link></Button>
            </div>
            <div role="img" aria-label="Example of the board: three items across a week, with the names of the customers on the days each one is booked."
              className="rounded-xl bg-white p-4 shadow-md">
              <div className="grid grid-cols-[4.5rem_repeat(7,1fr)] gap-y-2 text-sm">
                <span />
                {days.map((day) => <span key={day} className="text-center text-quiet">{day}</span>)}
                {example.map(([code, hires], row) => [
                  <span key={code} className="self-center font-mono font-medium" style={{ gridRow: row + 2 }}>{code}</span>,
                  <span key={`${code} line`} className="rounded-md bg-free-soft" style={{ gridRow: row + 2, gridColumn: '2 / -1' }} />,
                  ...hires.map(([name, first, length]) => (
                    <span key={code + name} className="z-10 truncate rounded-md bg-booked px-2 py-2.5 font-medium text-white"
                      style={{ gridRow: row + 2, gridColumn: `${first + 1} / span ${length}` }}>{name}</span>
                  )),
                ])}
              </div>
              <p className="mt-3 text-sm text-quiet">Green is free.</p>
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
            <p className="mt-2 text-quiet">These parts are being built. For now, note prices and payments as you do today.</p>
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
