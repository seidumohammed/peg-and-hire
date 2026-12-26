import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router';
import { api, type Schemas } from '../api/client';
import type { Me } from '../session';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Field } from '../ui/field';
import { Empty, Loading, Problem } from '../ui/notice';
import { ModelForm } from './ModelForm';

export function EquipmentPage() {
  const me = useOutletContext<Me>();
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const models = useQuery({ queryKey: ['models'], queryFn: () => api.get<Schemas['ModelSummary'][]>('/api/models') });
  const owner = me.role === 'OWNER';
  const shown = models.data?.filter((model) => model.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="space-y-6">
      <title>{`Equipment · ${me.shop.name}`}</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Equipment</h1>
        {owner && <Button onClick={() => setAdding(true)}><Plus aria-hidden className="size-5" /> Add equipment</Button>}
      </div>
      {models.isPending && <Loading />}
      <Problem error={models.error} />
      {models.data?.length === 0 && (
        <Empty title="No equipment yet">
          {owner ? 'Add a type of equipment first, such as a hammer drill. Then add each one you own, with its own code.'
            : 'The shop owner has not added any equipment yet.'}
        </Empty>
      )}
      {!!models.data?.length && (
        <>
          <div className="max-w-sm">
            <Field label="Find equipment" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {shown?.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {shown.map((model) => (
                <li key={model.id}>
                  <Link to={`/equipment/${model.id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 -outline-offset-3 hover:bg-paper">
                    <span className="flex-1 font-medium wrap-anywhere">{model.name}</span>
                    <span className="text-right text-quiet">
                      {model.unitsTotal === 0 ? 'No units yet' : `${model.unitsInService} of ${model.unitsTotal} in service`}
                    </span>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-quiet" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p role="status" className="text-quiet">Nothing matches “{search}”.</p>}
        </>
      )}
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add equipment">
        <ModelForm currency={me.shop.currency} onSaved={(saved) => {
          void queries.invalidateQueries({ queryKey: ['models'] });
          void navigate(`/equipment/${saved.id}`);
        }} />
      </Dialog>
    </div>
  );
}
