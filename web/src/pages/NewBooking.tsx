import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useOutletContext, useSearchParams } from 'react-router';
import { api, type Schemas } from '../api/client';
import type { Me } from '../session';
import { shopNow, showFullMoment, showTime, suggestTimes } from '../time';
import { Button } from '../ui/button';
import { Field, TextArea } from '../ui/field';
import { fieldErrors, Problem } from '../ui/notice';
import { ItemsForm, type Wanted } from './ItemsForm';

type Customer = Schemas['CustomerView'];

/** Two steps. The first keeps the items for a while, so nobody else takes them during the second. */
export function NewBookingPage() {
  const me = useOutletContext<Me>();
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [params] = useSearchParams();
  const [holdId] = useState(() => crypto.randomUUID() as string);
  const [step, setStep] = useState<'items' | 'customer'>('items');
  const [start] = useState<Wanted>(() => {
    const model = params.get('model');
    const unit = params.get('unit');
    return {
      ...suggestTimes(shopNow(me.shop.timeZone), params.get('from') ?? undefined, params.get('to') ?? undefined),
      items: model ? [{ modelId: model, unitId: unit ?? undefined }] : [],
    };
  });
  const toRelease = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const hold = useMutation({
    mutationFn: (wanted: Wanted) => api.put<Schemas['HoldView']>(`/api/holds/${holdId}`, wanted),
    onSuccess: () => {
      toRelease.current = true;
      setStep('customer');
      window.scrollTo(0, 0);
    },
  });
  // Leaving the form gives the items back at once.
  useEffect(() => () => {
    if (toRelease.current) api.delete(`/api/holds/${holdId}`).catch(() => undefined);
  }, [holdId]);
  useEffect(() => {
    if (toRelease.current) heading.current?.focus();
  }, [step]);
  if (me.role === 'WORKSHOP') return <Navigate to="/board" replace />;

  const booked = (booking: Schemas['BookingView']) => {
    toRelease.current = false;
    queries.setQueryData(['bookings', booking.id], booking);
    for (const key of ['board', 'booking-list', 'free']) void queries.invalidateQueries({ queryKey: [key] });
    void navigate(`/bookings/${booking.id}`, { replace: true });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <title>{`New booking · ${me.shop.name}`}</title>
      <div>
        <p className="text-quiet">Step {step === 'items' ? 1 : 2} of 2</p>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">
          {step === 'items' ? 'New booking' : 'Who is it for?'}
        </h1>
      </div>
      <div hidden={step !== 'items'} className="rounded-xl border border-line bg-white p-5 sm:p-6">
        <ItemsForm start={start} except={holdId} error={hold.error} pending={hold.isPending} action="Continue" onSubmit={hold.mutate} />
      </div>
      {step === 'customer' && hold.data && (
        <>
          <section aria-label="Kept items" className="rounded-xl border border-line bg-white p-5 sm:p-6">
            <p className="font-medium">{showFullMoment(hold.data.startsAt)} to {showFullMoment(hold.data.endsAt)}</p>
            <ul className="mt-2 space-y-1">
              {hold.data.items.map((item) => <li key={item.unitId}>{item.modelName} <span className="font-mono text-sm text-quiet">{item.unitCode}</span></li>)}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-quiet">Kept for you until {showTime(hold.data.keptUntil)}.</p>
              <Button kind="quiet" className="px-2" onClick={() => setStep('items')}><ArrowLeft aria-hidden className="size-4" /> Change</Button>
            </div>
          </section>
          <CustomerForm holdId={holdId} onBooked={booked} />
        </>
      )}
    </div>
  );
}

function useSettled(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

function CustomerForm({ holdId, onBooked }: { holdId: string; onBooked: (booking: Schemas['BookingView']) => void }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '' });
  const [known, setKnown] = useState<Customer | null>(null);
  const [note, setNote] = useState('');
  const search = useSettled((form.name || form.phone).trim());
  const matches = useQuery({
    queryKey: ['customers', search],
    queryFn: () => api.get<Customer[]>(`/api/customers?search=${encodeURIComponent(search)}`),
    enabled: search.length >= 2 && !known,
  });
  const book = useMutation({
    mutationFn: () => api.post<Schemas['BookingView']>('/api/bookings', { holdId, note, ...(known ? { customerId: known.id } : { newCustomer: form }) }),
    onSuccess: onBooked,
  });
  const wrong = fieldErrors(book.error);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    book.mutate();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-5 rounded-xl border border-line bg-white p-5 sm:p-6">
      <Problem error={book.error} />
      {known ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-free-soft p-4">
          <p><strong className="font-semibold">{known.name}</strong><br />{[known.phone, known.email].filter(Boolean).join(', ')}</p>
          <Button kind="quiet" className="px-2" onClick={() => setKnown(null)}>Someone else</Button>
        </div>
      ) : (
        <>
          <Field label="Customer's name" autoComplete="off" value={form.name} error={wrong.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div role="status">
            {search.length >= 2 && !!matches.data?.length && (
              <div className="rounded-md border border-line p-3">
                <p className="mb-1 text-sm text-quiet">Been here before?</p>
                <ul>
                  {matches.data.map((customer) => (
                    <li key={customer.id}>
                      <Button kind="quiet" className="w-full justify-start px-2 text-left" onClick={() => setKnown(customer)}>
                        <span className="wrap-anywhere">{customer.name}, {customer.phone || customer.email}</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone" type="tel" autoComplete="off" hint="Or an email." value={form.phone} error={wrong.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Field label="Email" type="email" autoComplete="off" hint="Or a phone number." value={form.email} error={wrong.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
        </>
      )}
      <TextArea label="Note (optional)" value={note} error={wrong.note} onChange={(e) => setNote(e.target.value)} />
      <Button type="submit" className="w-full sm:w-auto" disabled={book.isPending}>{book.isPending ? 'Booking…' : 'Book'}</Button>
    </form>
  );
}
