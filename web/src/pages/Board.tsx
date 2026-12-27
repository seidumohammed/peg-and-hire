import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState, useSyncExternalStore, type PointerEvent } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router';
import { api, type Schemas } from '../api/client';
import type { Me } from '../session';
import { addDays, dayOf, daysAfter, shopNow, showDay, showDayNumber, showLongDay, showMoment, showMonth, showWeekday } from '../time';
import { Button } from '../ui/button';
import { cn } from '../ui/cn';
import { Empty, Loading, Problem } from '../ui/notice';

type View = Schemas['BoardView'];
type Tag = Schemas['Tag'];

const wide = window.matchMedia('(min-width: 768px)');
const useWide = () => useSyncExternalStore(
  (changed) => { wide.addEventListener('change', changed); return () => wide.removeEventListener('change', changed); },
  () => wide.matches,
);

const nameOf = (tag: Tag) => (tag.held ? 'Being booked' : tag.customer || 'Booked');
const describe = (tag: Tag) => `${nameOf(tag)}, ${showMoment(tag.startsAt)} to ${showMoment(tag.endsAt)}`;

export function BoardPage() {
  const me = useOutletContext<Me>();
  const isWide = useWide();
  const [params, setParams] = useSearchParams();
  const [length, setLength] = useState(14);
  const today = dayOf(shopNow(me.shop.timeZone));
  const from = /^\d{4}-\d\d-\d\d$/.test(params.get('from') ?? '') ? params.get('from')! : today;
  const days = isWide ? length : 1;
  const board = useQuery({
    queryKey: ['board', from, days],
    queryFn: () => api.get<View>(`/api/board?from=${from}&days=${days}`),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const canBook = me.role !== 'WORKSHOP';
  const go = (day: string) => setParams(day === today ? {} : { from: day }, { replace: true });
  const step = isWide ? 7 : 1;
  const view = board.data;

  return (
    <div className="space-y-5">
      <title>{`Board · ${me.shop.name}`}</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Board</h1>
        {canBook && (
          <Button asChild>
            <Link to={from > today ? `/bookings/new?from=${from}` : '/bookings/new'}><Plus aria-hidden className="size-5" /> New booking</Link>
          </Button>
        )}
      </div>
      <Problem error={board.error} />
      {board.isPending && <Loading />}
      {view && view.models.length === 0 && (
        <Empty title="Nothing on the board yet">
          {me.role === 'OWNER' ? <>Each item you own gets a row here. <Link to="/equipment" className="font-medium text-brand underline">Add your items</Link></>
            : 'The shop owner has not added any items yet.'}
        </Empty>
      )}
      {view && view.models.length > 0 && (
        <>
          <p>
            Today: <strong className="font-semibold">{view.goingOutToday}</strong> going out,{' '}
            <strong className="font-semibold">{view.comingBackToday}</strong> coming back
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button kind="plain" className="px-3" aria-label={isWide ? 'A week earlier' : 'The day before'} onClick={() => go(addDays(from, -step))}>
              <ChevronLeft aria-hidden className="size-5" />
            </Button>
            <Button kind="plain" onClick={() => go(today)}>Today</Button>
            <Button kind="plain" className="px-3" aria-label={isWide ? 'A week later' : 'The next day'} onClick={() => go(addDays(from, step))}>
              <ChevronRight aria-hidden className="size-5" />
            </Button>
            <p aria-live="polite" className="px-2 font-medium">
              {isWide ? `${showDay(from)} to ${showDay(addDays(from, days - 1))}` : showLongDay(from)}
            </p>
            {isWide && (
              <label className="ml-auto flex items-center gap-2">
                Show
                <select value={length} onChange={(e) => setLength(Number(e.target.value))} className="min-h-11 rounded-md border border-field bg-white px-3">
                  <option value={7}>1 week</option>
                  <option value={14}>2 weeks</option>
                  <option value={28}>4 weeks</option>
                </select>
              </label>
            )}
          </div>
          {isWide && view.days > 1 ? <Calendar view={view} today={today} canBook={canBook} /> : <OneDay view={view} canBook={canBook} />}
        </>
      )}
    </div>
  );
}

/** Rows of items, with each hire hanging across its days. */
function Calendar({ view, today, canBook }: { view: View; today: string; canBook: boolean }) {
  const navigate = useNavigate();
  const [drag, setDrag] = useState<{ unit: string; start: number; end: number } | null>(null);
  const { from, days, now } = view;
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const percent = (value: number) => `${(Math.min(Math.max(value, 0), days) / days) * 100}%`;
  const nowAt = daysAfter(from, now);
  const dayAt = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.min(Math.max(Math.floor(((event.clientX - box.left) / box.width) * days), 0), days - 1);
  };
  // A quicker way for a mouse. The New booking button does the same for everyone.
  const dragging = (modelId: string, unitId: string) => canBook ? {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'touch' || event.button !== 0 || event.target !== event.currentTarget) return;
      const day = dayAt(event);
      if (dates[day]! < today) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ unit: unitId, start: day, end: day });
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (drag?.unit === unitId) setDrag({ ...drag, end: Math.max(dayAt(event), drag.start) });
    },
    onPointerCancel: () => setDrag(null),
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (drag?.unit !== unitId) return;
      setDrag(null);
      const end = Math.max(dayAt(event), drag.start);
      void navigate(`/bookings/new?model=${modelId}&unit=${unitId}&from=${dates[drag.start]}&to=${dates[end]}`);
    },
  } : {};

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <div aria-hidden className="flex border-b border-line">
          <div className="w-32 shrink-0" />
          {dates.map((date, i) => (
            <div key={date} className={cn('min-w-0 flex-1 border-l border-line py-2 text-center text-sm leading-tight', date === today && 'bg-brand text-white')}>
              <p>{showWeekday(date).slice(0, days > 14 ? 1 : 3)}</p>
              <p className="font-semibold">{showDayNumber(date)}</p>
              {days <= 14 && <p className="text-xs">{i === 0 || showDayNumber(date) === '1' ? showMonth(date) : '\u00a0'}</p>}
            </div>
          ))}
        </div>
        {view.models.map((model) => (
          <section key={model.id} aria-label={model.name}>
            <h2 className="border-b border-line bg-paper px-4 py-1.5 font-semibold wrap-anywhere">{model.name}</h2>
            <ul>
              {model.units.map((unit) => {
                const tags = view.tags.filter((tag) => tag.unitId === unit.id);
                return (
                  <li key={unit.id} className="flex border-b border-line">
                    <p className="w-32 shrink-0 truncate px-4 py-3 font-mono text-sm font-medium" title={unit.code}>{unit.code}</p>
                    <div className={cn('relative min-h-12 flex-1 touch-pan-y select-none', canBook && 'cursor-cell')} {...dragging(model.id, unit.id)}
                      style={{ backgroundImage: 'linear-gradient(to right, var(--color-line) 1px, transparent 1px)', backgroundSize: `${100 / days}% 100%` }}>
                      {tags.length === 0 && <span className="sr-only">Free</span>}
                      {nowAt >= 0 && nowAt < days && <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-brand/50" style={{ left: percent(nowAt) }} />}
                      {drag?.unit === unit.id && (
                        <div aria-hidden className="pointer-events-none absolute inset-y-1 rounded-md border-2 border-dashed border-brand bg-free-soft"
                          style={{ left: percent(drag.start), right: `calc(100% - ${percent(drag.end + 1)})` }} />
                      )}
                      {tags.length > 0 && (
                        <ul>
                          {tags.map((tag) => <TagBar key={tag.bookingId} tag={tag} from={from} days={days} percent={percent} link={canBook && !tag.held} />)}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {canBook && <p className="text-sm text-quiet">Drag across free days to book that item. The striped part of a booking is time to clean and check it.</p>}
    </div>
  );
}

function TagBar({ tag, from, days, percent, link }: {
  tag: Tag; from: string; days: number; percent: (value: number) => string; link: boolean;
}) {
  const start = daysAfter(from, tag.startsAt);
  const end = daysAfter(from, tag.endsAt);
  const look = cn(
    'absolute inset-y-1.5 z-10 flex min-w-6 items-center overflow-hidden px-2 text-sm font-medium whitespace-nowrap',
    tag.held ? 'border border-dashed border-idle bg-idle-soft text-idle' : 'bg-booked-soft text-booked ring-1 ring-booked/30 ring-inset',
    start >= 0 && 'rounded-l-md', end <= days && 'rounded-r-md',
  );
  const place = { left: percent(start), width: `calc(${percent(end)} - ${percent(start)})` };
  return (
    <li>
      <div aria-hidden className="striped absolute inset-y-1.5 rounded-r-md" style={{ left: percent(end), width: `calc(${percent(daysAfter(from, tag.readyAt))} - ${percent(end)})` }} />
      {end > 0 && (link
        ? <Link to={`/bookings/${tag.bookingId}`} draggable={false} title={describe(tag)} aria-label={describe(tag)} className={cn(look, 'hover:bg-booked hover:text-white')} style={place}>{nameOf(tag)}</Link>
        : <span title={describe(tag)} className={look} style={place}><span aria-hidden>{nameOf(tag)}</span><span className="sr-only">{describe(tag)}</span></span>)}
    </li>
  );
}

/** The same information as a list, for a small screen. */
function OneDay({ view, canBook }: { view: View; canBook: boolean }) {
  return (
    <div className="space-y-6">
      {view.models.map((model) => (
        <section key={model.id} aria-label={model.name}>
          <h2 className="font-semibold wrap-anywhere">{model.name}</h2>
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
            {model.units.map((unit) => {
              const tags = view.tags.filter((tag) => tag.unitId === unit.id);
              return (
                <li key={unit.id} className="flex min-h-14 items-center gap-4 px-4 py-2">
                  <span className="w-24 shrink-0 font-mono text-sm font-medium wrap-anywhere">{unit.code}</span>
                  {tags.length === 0 ? <span className="rounded-full bg-free-soft px-3 py-1 text-sm font-medium text-free">Free all day</span> : (
                    <ul className="min-w-0 flex-1 space-y-2">
                      {tags.map((tag) => (
                        <li key={tag.bookingId}>
                          {canBook && !tag.held
                            ? <Link to={`/bookings/${tag.bookingId}`} className="inline-flex min-h-11 items-center font-medium text-booked underline wrap-anywhere">{nameOf(tag)}</Link>
                            : <span className="font-medium">{nameOf(tag)}</span>}
                          <span className="block text-sm text-quiet">{showMoment(tag.startsAt)} to {showMoment(tag.endsAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
