import { useInfiniteQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router';
import { api, type Schemas } from '../api/client';
import type { Me } from '../session';
import { showFullMoment } from '../time';
import { Button } from '../ui/button';
import { Field, Select } from '../ui/field';
import { Empty, Loading, Problem } from '../ui/notice';

export function BookingsPage() {
  const me = useOutletContext<Me>();
  const [show, setShow] = useState('COMING');
  const [search, setSearch] = useState('');
  const [asked, setAsked] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['booking-list', show, asked],
    queryFn: ({ pageParam }) => api.get<Schemas['BookingPage']>(
      `/api/bookings?show=${show}&search=${encodeURIComponent(asked)}${pageParam && `&after=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (page) => (page.more ? page.bookings.at(-1)?.id : undefined),
    enabled: me.role !== 'WORKSHOP',
  });
  if (me.role === 'WORKSHOP') return <Navigate to="/board" replace />;
  const rows = list.data?.pages.flatMap((page) => page.bookings);

  return (
    <div className="space-y-6">
      <title>{`Bookings · ${me.shop.name}`}</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Bookings</h1>
        <Button asChild><Link to="/bookings/new"><Plus aria-hidden className="size-5" /> New booking</Link></Button>
      </div>
      <form role="search" className="grid items-end gap-4 sm:grid-cols-[12rem_1fr_auto]" onSubmit={(event) => { event.preventDefault(); setAsked(search.trim()); }}>
        <Select label="Show" value={show} onChange={(e) => setShow(e.target.value)}>
          <option value="COMING">Now and coming</option>
          <option value="EARLIER">Earlier</option>
          <option value="CANCELLED">Cancelled</option>
        </Select>
        <Field label="Customer or booking number" type="search" value={search}
          onChange={(e) => { setSearch(e.target.value); if (!e.target.value) setAsked(''); }} />
        <Button type="submit" kind="plain">Find</Button>
      </form>
      <Problem error={list.error} />
      {list.isPending && <Loading />}
      {rows?.length === 0 && (asked
        ? <p role="status" className="text-quiet">No booking here matches “{asked}”.</p>
        : <Empty title="No bookings here">{show === 'COMING' ? 'New bookings show here and on the board.' : 'There is nothing to show yet.'}</Empty>)}
      {!!rows?.length && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {rows.map((booking) => (
            <li key={booking.id}>
              <Link to={`/bookings/${booking.id}`} className="grid gap-x-6 gap-y-1 px-5 py-4 -outline-offset-3 hover:bg-paper sm:grid-cols-[4rem_1fr_1fr]">
                <span className="font-mono text-quiet">#{booking.number}</span>
                <span className="min-w-0 wrap-anywhere"><span className="font-medium">{booking.customer}</span><br /><span className="text-quiet">{booking.items}</span></span>
                <span>{showFullMoment(booking.startsAt)}<br />to {showFullMoment(booking.endsAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <Button kind="plain" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
          {list.isFetchingNextPage ? 'Loading…' : 'Show more'}
        </Button>
      )}
    </div>
  );
}
