import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CalendarCheck, CalendarX, Pencil } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useOutletContext, useParams } from 'react-router';
import { api, type Schemas } from '../api/client';
import type { Me } from '../session';
import { dayOf, showFullMoment } from '../time';
import { Button } from '../ui/button';
import { cn } from '../ui/cn';
import { Dialog } from '../ui/dialog';
import { Field, TextArea } from '../ui/field';
import { fieldErrors, Loading, Problem } from '../ui/notice';
import { ItemsForm, type Wanted } from './ItemsForm';

type View = Schemas['BookingView'];

function useBooking() {
  const { id = '' } = useParams();
  const queries = useQueryClient();
  const booking = useQuery({ queryKey: ['bookings', id], queryFn: () => api.get<View>(`/api/bookings/${id}`) });
  const saved = (view: View) => {
    queries.setQueryData(['bookings', id], view);
    for (const key of ['board', 'booking-list', 'free']) void queries.invalidateQueries({ queryKey: [key] });
  };
  return { id, booking, saved, reload: () => queries.invalidateQueries({ queryKey: ['bookings', id] }) };
}

const back = (to: string, text: string) => (
  <Link to={to} className="inline-flex min-h-11 items-center gap-2 font-medium text-brand"><ArrowLeft aria-hidden className="size-4" /> {text}</Link>
);

function CustomerEdit({ customer, onSaved }: { customer: Schemas['CustomerView']; onSaved: () => void }) {
  const [form, setForm] = useState({ name: customer.name, phone: customer.phone, email: customer.email });
  const save = useMutation({
    mutationFn: () => api.put(`/api/customers/${customer.id}`, { version: customer.version, details: form }),
    onSuccess: onSaved,
  });
  const wrong = fieldErrors(save.error);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Problem error={save.error} />
      <Field label="Name" value={form.name} error={wrong.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <Field label="Phone" type="tel" value={form.phone} error={wrong.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      <Field label="Email" type="email" value={form.email} error={wrong.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <Button type="submit" className="w-full" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
    </form>
  );
}

export function BookingPage() {
  const me = useOutletContext<Me>();
  const { id, booking, saved, reload } = useBooking();
  const [open, setOpen] = useState<'cancel' | 'customer' | null>(null);
  const cancel = useMutation({
    mutationFn: () => api.post<View>(`/api/bookings/${id}/cancel`, { version: booking.data?.version }),
    onSuccess: (view) => {
      saved(view);
      setOpen(null);
    },
  });
  if (me.role === 'WORKSHOP') return <Navigate to="/board" replace />;
  if (booking.isPending) return <Loading />;
  if (booking.isError) return <div className="space-y-4">{back('/bookings', 'Bookings')}<Problem error={booking.error} /></div>;
  const { number, state, startsAt, endsAt, customer, items, note } = booking.data;
  const live = state === 'CONFIRMED';
  const Icon = live ? CalendarCheck : CalendarX;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <title>{`Booking #${number} · ${me.shop.name}`}</title>
      <div className="flex flex-wrap justify-between gap-x-6">
        {back('/bookings', 'Bookings')}
        <Link to={`/board?from=${dayOf(startsAt)}`} className="inline-flex min-h-11 items-center gap-2 font-medium text-brand">
          See it on the board <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">Booking #{number}</h1>
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium', live ? 'bg-booked-soft text-booked' : 'bg-idle-soft text-idle')}>
            <Icon aria-hidden className="size-4" /> {live ? 'Booked' : 'Cancelled'}
          </span>
        </div>
        {live && (
          <div className="flex flex-wrap gap-2">
            <Button asChild kind="plain"><Link to={`/bookings/${id}/edit`}><Pencil aria-hidden className="size-4" /> Change</Link></Button>
            <Button kind="quiet" className="px-2 text-late" onClick={() => setOpen('cancel')}>Cancel booking</Button>
          </div>
        )}
      </div>
      <dl className="grid gap-6 rounded-xl border border-line bg-white p-5 sm:grid-cols-2 sm:p-6">
        <div><dt className="text-quiet">Collected</dt><dd className="font-medium">{showFullMoment(startsAt)}</dd></div>
        <div><dt className="text-quiet">Back by</dt><dd className="font-medium">{showFullMoment(endsAt)}</dd></div>
        <div className="min-w-0">
          <dt className="text-quiet">Customer</dt>
          <dd className="wrap-anywhere">
            <span className="font-medium">{customer.name}</span>
            {customer.phone && <><br /><a href={`tel:${customer.phone.replaceAll(/[^\d+]/g, '')}`} className="inline-block min-h-6 text-brand underline">{customer.phone}</a></>}
            {customer.email && <><br /><a href={`mailto:${customer.email}`} className="inline-block min-h-6 text-brand underline">{customer.email}</a></>}
            <br /><Button kind="quiet" className="-ml-2 px-2" onClick={() => setOpen('customer')}>Edit customer</Button>
          </dd>
        </div>
        <div>
          <dt className="text-quiet">Items</dt>
          <dd>
            <ul>{items.map((item, i) => <li key={i} className="wrap-anywhere"><span className="font-medium">{item.modelName}</span> <span className="font-mono text-sm text-quiet">{item.unitCode}</span></li>)}</ul>
          </dd>
        </div>
        {note && <div className="sm:col-span-2"><dt className="text-quiet">Note</dt><dd className="whitespace-pre-line wrap-anywhere">{note}</dd></div>}
      </dl>
      <Dialog open={open === 'cancel'} onClose={() => setOpen(null)} title={`Cancel booking #${number}?`}
        description="The items become free for others at once. The booking stays in the list of cancelled bookings.">
        <div className="space-y-4">
          <Problem error={cancel.error} />
          <div className="flex flex-wrap gap-3">
            <Button kind="danger" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{cancel.isPending ? 'Cancelling…' : 'Yes, cancel it'}</Button>
            <Button kind="plain" onClick={() => setOpen(null)}>Keep it</Button>
          </div>
        </div>
      </Dialog>
      <Dialog open={open === 'customer'} onClose={() => setOpen(null)} title="Edit customer">
        <CustomerEdit customer={customer} onSaved={() => {
          setOpen(null);
          void reload();
        }} />
      </Dialog>
    </div>
  );
}

export function EditBookingPage() {
  const me = useOutletContext<Me>();
  const navigate = useNavigate();
  const { id, booking, saved } = useBooking();
  if (me.role === 'WORKSHOP') return <Navigate to="/board" replace />;
  if (booking.isPending) return <Loading />;
  if (booking.isError) return <div className="space-y-4">{back('/bookings', 'Bookings')}<Problem error={booking.error} /></div>;
  if (booking.data.state !== 'CONFIRMED') return <Navigate to={`/bookings/${id}`} replace />;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <title>{`Change booking #${booking.data.number} · ${me.shop.name}`}</title>
      {back(`/bookings/${id}`, `Booking #${booking.data.number}`)}
      <h1 className="text-2xl font-semibold">Change booking #{booking.data.number}</h1>
      <EditForm booking={booking.data} onSaved={(view) => {
        saved(view);
        void navigate(`/bookings/${id}`, { replace: true });
      }} />
    </div>
  );
}

function EditForm({ booking, onSaved }: { booking: View; onSaved: (view: View) => void }) {
  // The version from when the form was opened, so a change by someone else is noticed.
  const [first] = useState(booking);
  const [note, setNote] = useState(first.note);
  const save = useMutation({
    mutationFn: (wanted: Wanted) => api.put<View>(`/api/bookings/${first.id}`, { ...wanted, version: first.version, note }),
    onSuccess: onSaved,
  });
  return (
    <div className="rounded-xl border border-line bg-white p-5 sm:p-6">
      <ItemsForm start={first} except={first.id} error={save.error} pending={save.isPending} action="Save changes" onSubmit={save.mutate}>
        <TextArea label="Note (optional)" value={note} error={fieldErrors(save.error).note} onChange={(e) => setNote(e.target.value)} />
      </ItemsForm>
    </div>
  );
}
