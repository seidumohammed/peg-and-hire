import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { api, type Schemas } from '../api/client';
import { Button } from '../ui/button';
import { cn } from '../ui/cn';

type Props = { models: Schemas['ModelSummary'][]; onAdd: () => void; onHide: () => void };

/** Shows a new owner what to do first. Goes away when all is done or when they hide it. */
export function FirstSteps({ models, onAdd, onHide }: Props) {
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api.get<Schemas['StaffList']>('/api/staff') });
  const empty = models.find((model) => model.unitsTotal === 0);
  const steps: { title: string; text: string; done: boolean; action: ReactNode }[] = [
    {
      title: 'Add your equipment',
      text: 'Add each type once, such as "18V hammer drill".',
      done: models.length > 0,
      action: <Button onClick={onAdd}>Add equipment</Button>,
    },
    {
      title: 'Add your items',
      text: 'Own 3 of the same type? Add 3 items, each with its own code.',
      done: models.some((model) => model.unitsTotal > 0),
      action: empty && <Button asChild><Link to={`/equipment/${empty.id}`}>Add items to {empty.name}</Link></Button>,
    },
    {
      title: 'Invite your staff',
      text: 'Send each person their own link. Skip this if you work alone.',
      done: !!staff.data && staff.data.staff.length + staff.data.invitations.length > 1,
      action: <Button asChild><Link to="/staff">Go to staff</Link></Button>,
    },
  ];
  // Wait for the answer, so the card does not appear and then vanish.
  if (staff.isPending || steps.every((step) => step.done)) return null;
  const current = steps.findIndex((step) => !step.done);

  return (
    <section aria-labelledby="first-steps" className="rounded-xl border border-line bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 id="first-steps" className="text-xl font-semibold">First steps</h2>
        <Button kind="quiet" className="-my-2 px-2" onClick={onHide}>Hide<span className="sr-only"> first steps</span></Button>
      </div>
      <ol className="mt-4 space-y-5">
        {steps.map(({ title, text, done, action }, i) => (
          <li key={title} className="flex gap-4">
            <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full border-2 font-medium',
              done ? 'border-brand bg-brand text-white' : i === current ? 'border-brand text-brand' : 'border-line text-quiet')}>
              {done ? <Check className="size-4" /> : i + 1}
            </span>
            <div className="min-w-0">
              <h3 className="font-semibold">{title}{done && <span className="sr-only"> (done)</span>}</h3>
              {!done && <p className="text-quiet">{text}</p>}
              {i === current && <div className="mt-3">{action}</div>}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-5 border-t border-line pt-4 text-quiet">Once you have items, take bookings on the <Link to="/board" className="font-medium text-brand underline">Board</Link>.</p>
    </section>
  );
}
