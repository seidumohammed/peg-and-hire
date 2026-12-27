import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { api, type Schemas } from '../api/client';
import { toInput } from '../time';
import { Button } from '../ui/button';
import { Field, Select } from '../ui/field';
import { fieldErrors, Problem } from '../ui/notice';

export type Choice = { modelId: string; unitId?: string };
export type Wanted = { startsAt: string; endsAt: string; items: Choice[] };

type Props = {
  start: Wanted;
  /** A booking or hold whose own items count as free. */
  except: string;
  error: unknown;
  pending: boolean;
  action: string;
  children?: ReactNode;
  onSubmit: (wanted: Wanted) => void;
};

/** When, and which items. Shows what is free as soon as the times change. */
export function ItemsForm({ start, except, error, pending, action, children, onSubmit }: Props) {
  const [startsAt, setStart] = useState(toInput(start.startsAt));
  const [endsAt, setEnd] = useState(toInput(start.endsAt));
  const [rows, setRows] = useState(() => start.items.map((item) => ({ ...item, key: crypto.randomUUID() as string })));
  const ready = !!startsAt && !!endsAt && startsAt < endsAt;
  const free = useQuery({
    queryKey: ['free', startsAt, endsAt, except],
    queryFn: () => api.get<Schemas['FreeModel'][]>(`/api/availability?from=${startsAt}&to=${endsAt}&booking=${except}`),
    enabled: ready,
    placeholderData: keepPreviousData,
  });
  const wrong = { ...fieldErrors(free.error), ...fieldErrors(error) };
  const models = free.data ?? [];
  const chosen = (modelId: string) => rows.filter((row) => row.modelId === modelId).length;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ startsAt, endsAt, items: rows.map(({ modelId, unitId }) => (unitId ? { modelId, unitId } : { modelId })) });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      <Problem error={error} />
      <fieldset>
        <legend className="mb-4 text-xl font-semibold">When</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Collected" type="datetime-local" value={startsAt} error={wrong.startsAt} onChange={(e) => setStart(e.target.value)} />
          <Field label="Back by" type="datetime-local" value={endsAt} onChange={(e) => setEnd(e.target.value)}
            error={wrong.endsAt ?? (startsAt && endsAt && startsAt >= endsAt ? 'The return must be after the collection.' : undefined)} />
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-4 text-xl font-semibold">Items</legend>
        {rows.length > 0 && (
          <ul className="mb-5 divide-y divide-line rounded-xl border border-line">
            {rows.map((row, i) => {
              const model = models.find((m) => m.id === row.modelId);
              const name = model?.name ?? 'Item';
              const others = rows.filter((other) => other !== row).map((other) => other.unitId);
              const units = model?.free.filter((unit) => !others.includes(unit.id)) ?? [];
              const gone = !!row.unitId && !!model && !units.some((unit) => unit.id === row.unitId);
              const short = !!model && !row.unitId && chosen(row.modelId) > model.free.length;
              const set = (unitId: string) => setRows(rows.map((old) => (old === row ? { ...old, unitId: unitId || undefined } : old)));
              return (
                <li key={row.key} className="flex flex-wrap items-end gap-x-4 gap-y-2 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <Select label={name} value={row.unitId ?? ''} onChange={(e) => set(e.target.value)}
                      error={gone || short ? 'Not free at these times.' : undefined}>
                      <option value="">Any free one</option>
                      {gone && <option value={row.unitId}>The one you chose (not free)</option>}
                      {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.code}</option>)}
                    </Select>
                  </div>
                  <Button kind="quiet" className="px-2" onClick={() => setRows(rows.filter((old) => old !== row))}>
                    <Trash2 aria-hidden className="size-4" /> Remove<span className="sr-only"> item {i + 1}, {name}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <Select label={rows.length ? 'Add another item' : 'Add an item'} value="" error={wrong.items} disabled={!ready || free.isPending}
          onChange={(e) => e.target.value && setRows([...rows, { modelId: e.target.value, key: crypto.randomUUID() }])}>
          <option value="">{ready ? 'Choose equipment' : 'Choose the times first'}</option>
          {models.map((model) => {
            const left = model.free.length - chosen(model.id);
            return (
              <option key={model.id} value={model.id} disabled={left <= 0}>
                {`${model.name}: ${left <= 0 ? 'none free' : `${left} of ${model.unitsInService} free`}`}
              </option>
            );
          })}
        </Select>
        {free.data?.length === 0 && <p className="mt-2 text-quiet">There are no items in service yet. The owner adds them under Equipment.</p>}
      </fieldset>
      {children}
      <Button type="submit" className="w-full sm:w-auto" disabled={pending}>{pending ? 'Checking…' : action}</Button>
    </form>
  );
}
