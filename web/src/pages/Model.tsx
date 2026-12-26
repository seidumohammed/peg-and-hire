import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Archive, CircleCheck, CircleHelp, Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useOutletContext, useParams } from 'react-router';
import { api, type Schemas } from '../api/client';
import { showMoney } from '../money';
import type { Me } from '../session';
import { Button } from '../ui/button';
import { cn } from '../ui/cn';
import { Dialog } from '../ui/dialog';
import { Field, Select } from '../ui/field';
import { Empty, fieldErrors, Loading, Problem } from '../ui/notice';
import { ModelForm } from './ModelForm';

type Unit = Schemas['UnitView'];

const states = {
  IN_SERVICE: { label: 'In service', icon: CircleCheck, look: 'bg-free-soft text-free' },
  RETIRED: { label: 'Retired', icon: Archive, look: 'bg-idle-soft text-idle' },
  LOST: { label: 'Lost', icon: CircleHelp, look: 'bg-late-soft text-late' },
} as const;

function StateLabel({ state }: { state: Unit['serviceState'] }) {
  const { label, icon: Icon, look } = states[state];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap', look)}>
      <Icon aria-hidden className="size-4" /> {label}
    </span>
  );
}

function UnitForm({ modelId, unit, onSaved }: { modelId: string; unit?: Unit; onSaved: () => void }) {
  const [code, setCode] = useState(unit?.code ?? '');
  const [serialNumber, setSerial] = useState(unit?.serialNumber ?? '');
  const [serviceState, setState] = useState<Unit['serviceState']>(unit?.serviceState ?? 'IN_SERVICE');
  const save = useMutation({
    mutationFn: () => unit
      ? api.put<Unit>(`/api/units/${unit.id}`, { version: unit.version, code, serialNumber, serviceState })
      : api.post<Unit>(`/api/models/${modelId}/units`, { code, serialNumber }),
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
      <Field label="Code" hint="The label on the item, such as DRL-014." autoCapitalize="characters" className="font-mono"
        value={code} error={wrong.code} onChange={(e) => setCode(e.target.value)} />
      <Field label="Serial number (optional)" className="font-mono" value={serialNumber} error={wrong.serialNumber}
        onChange={(e) => setSerial(e.target.value)} />
      {unit && (
        <Select label="State" value={serviceState} onChange={(e) => setState(e.target.value as Unit['serviceState'])}>
          {Object.entries(states).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      )}
      <Button type="submit" className="w-full" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : unit ? 'Save changes' : 'Add item'}
      </Button>
    </form>
  );
}

export function ModelPage() {
  const { id = '' } = useParams();
  const me = useOutletContext<Me>();
  const queries = useQueryClient();
  const [open, setOpen] = useState<'model' | 'new' | Unit | null>(null);
  const query = useQuery({ queryKey: ['models', id], queryFn: () => api.get<Schemas['ModelView']>(`/api/models/${id}`) });
  const owner = me.role === 'OWNER';
  const saved = () => {
    setOpen(null);
    void queries.invalidateQueries({ queryKey: ['models'] });
  };
  const back = (
    <Link to="/equipment" className="inline-flex min-h-11 items-center gap-2 font-medium text-brand">
      <ArrowLeft aria-hidden className="size-4" /> Equipment
    </Link>
  );

  if (query.isPending) return <Loading />;
  if (query.isError) return <div className="space-y-4">{back}<Problem error={query.error} /></div>;
  const model = query.data;
  return (
    <div className="space-y-6">
      <title>{`${model.name} · ${me.shop.name}`}</title>
      {back}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold wrap-anywhere">{model.name}</h1>
          {model.description && <p className="mt-2 max-w-prose whitespace-pre-line text-quiet">{model.description}</p>}
        </div>
        {owner && <Button kind="plain" onClick={() => setOpen('model')}><Pencil aria-hidden className="size-4" /> Edit</Button>}
      </div>
      <dl className="flex flex-wrap gap-x-12 gap-y-4">
        <div><dt className="text-quiet">Deposit</dt><dd className="font-mono text-lg">{showMoney(model.depositMinor, me.shop.currency)}</dd></div>
        <div><dt className="text-quiet">Preparation time</dt><dd className="text-lg">{model.prepMinutes === 0 ? 'None' : model.prepMinutes === 1 ? '1 minute' : `${model.prepMinutes} minutes`}</dd></div>
      </dl>
      <section aria-labelledby="items" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="items" className="text-xl font-semibold">Items</h2>
          {owner && <Button onClick={() => setOpen('new')}><Plus aria-hidden className="size-5" /> Add item</Button>}
        </div>
        {model.units.length === 0 ? (
          <Empty title="No items yet">
            {owner ? 'Own 3 of these? Add 3 items, each with its own code, such as DRL-001, DRL-002 and DRL-003.'
              : 'The shop owner has not added any items yet.'}
          </Empty>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
            {model.units.map((unit) => (
              <li key={unit.id} className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 sm:gap-x-6">
                <span className="w-full font-mono font-medium sm:w-40">{unit.code}</span>
                <span className="w-full text-quiet empty:hidden wrap-anywhere sm:w-auto sm:flex-1 sm:empty:block">
                  {unit.serialNumber && <>Serial <span className="font-mono">{unit.serialNumber}</span></>}
                </span>
                <StateLabel state={unit.serviceState} />
                {owner && (
                  <Button kind="quiet" className="ml-auto px-2 sm:ml-0" onClick={() => setOpen(unit)}>
                    Edit<span className="sr-only"> {unit.code}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <Dialog open={open === 'model'} onClose={() => setOpen(null)} title="Edit equipment">
        <ModelForm model={model} currency={me.shop.currency} onSaved={saved} />
      </Dialog>
      <Dialog open={open === 'new'} onClose={() => setOpen(null)} title="Add item">
        <UnitForm modelId={id} onSaved={saved} />
      </Dialog>
      <Dialog open={typeof open === 'object' && open !== null} onClose={() => setOpen(null)} title="Edit item">
        {typeof open === 'object' && open && <UnitForm modelId={id} unit={open} onSaved={saved} />}
      </Dialog>
    </div>
  );
}
