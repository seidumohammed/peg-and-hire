import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useOutletContext } from 'react-router';
import { api, type Schemas } from '../api/client';
import { roleNames, type Me } from '../session';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Field, Select } from '../ui/field';
import { fieldErrors, Loading, Problem } from '../ui/notice';

type Person = Schemas['StaffView'];

function Invite({ onSaved }: { onSaved: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'COUNTER' });
  const [copied, setCopied] = useState<'yes' | 'failed'>();
  const invite = useMutation({
    mutationFn: () => api.post<Schemas['InviteLink']>('/api/staff/invitations', form),
    onSuccess: onSaved,
  });
  const wrong = fieldErrors(invite.error);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    invite.mutate();
  };
  if (invite.data) {
    const link = `${window.location.origin}/join#${invite.data.token}`;
    const copy = () => navigator.clipboard.writeText(link).then(() => setCopied('yes'), () => setCopied('failed'));
    return (
      <div className="space-y-5">
        <p>Send this link to {form.name} privately. It works once, for 7 days, and is not shown again.</p>
        <Field label="Link" readOnly value={link} className="font-mono text-sm" onFocus={(e) => e.target.select()} />
        <Button className="w-full" onClick={copy}><Copy aria-hidden className="size-4" /> Copy link</Button>
        <p role="status" className="text-quiet">
          {copied === 'yes' && 'Copied.'}
          {copied === 'failed' && 'Copying is blocked here. Select the link and copy it.'}
        </p>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Problem error={invite.error} />
      <Field label="Name" value={form.name} error={wrong.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <Field label="Email" type="email" hint="They will sign in with this." value={form.email} error={wrong.email}
        onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <Select label="Role" value={form.role} error={wrong.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
        <option value="COUNTER">Counter: serves customers</option>
        <option value="WORKSHOP">Workshop: repairs items</option>
      </Select>
      <Button type="submit" className="w-full" disabled={invite.isPending}>{invite.isPending ? 'Creating…' : 'Create link'}</Button>
    </form>
  );
}

export function StaffPage() {
  const me = useOutletContext<Me>();
  const queries = useQueryClient();
  const [inviting, setInviting] = useState(false);
  const [leaving, setLeaving] = useState<Person | null>(null);
  const list = useQuery({
    queryKey: ['staff'],
    queryFn: () => api.get<Schemas['StaffList']>('/api/staff'),
    enabled: me.role === 'OWNER',
  });
  const refresh = () => void queries.invalidateQueries({ queryKey: ['staff'] });
  const remove = useMutation({
    mutationFn: (person: Person) => api.delete(`/api/staff/${person.id}`),
    onSuccess: () => {
      setLeaving(null);
      refresh();
    },
  });
  if (me.role !== 'OWNER') return <Navigate to="/equipment" replace />;

  return (
    <div className="space-y-6">
      <title>{`Staff · ${me.shop.name}`}</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Staff</h1>
        <Button onClick={() => setInviting(true)}><Plus aria-hidden className="size-5" /> Invite someone</Button>
      </div>
      {list.isPending && <Loading />}
      <Problem error={list.error} />
      {list.data && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {list.data.staff.map((person) => (
            <li key={person.id} className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3">
              <span className="w-full sm:w-auto sm:flex-1">
                <span className="block font-medium wrap-anywhere">{person.name}</span>
                <span className="text-sm text-quiet wrap-anywhere">{person.email}</span>
              </span>
              <span className="w-24 text-quiet">{person.active ? roleNames[person.role] : 'Removed'}</span>
              <span className="ml-auto text-right sm:w-24">
                {person.active && person.id !== me.id && (
                  <Button kind="quiet" className="px-2" onClick={() => { remove.reset(); setLeaving(person); }}>
                    Remove<span className="sr-only"> {person.name}</span>
                  </Button>
                )}
                {person.id === me.id && <span className="px-2 text-quiet">You</span>}
              </span>
            </li>
          ))}
          {list.data.invitations.map((person) => (
            <li key={person.id} className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3">
              <span className="w-full sm:w-auto sm:flex-1">
                <span className="block font-medium wrap-anywhere">{person.name}</span>
                <span className="text-sm text-quiet wrap-anywhere">{person.email}</span>
              </span>
              <span className="w-24 text-quiet">{roleNames[person.role]}</span>
              <span className="ml-auto px-2 text-right text-quiet sm:w-24">Invited</span>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={inviting} onClose={() => setInviting(false)} title="Invite someone"><Invite onSaved={refresh} /></Dialog>
      <Dialog open={!!leaving} onClose={() => setLeaving(null)} title={`Remove ${leaving?.name ?? ''}?`}
        description="They are signed out at once and cannot sign in again. Their past work stays in the record.">
        <div className="space-y-4">
          <Problem error={remove.error} />
          <div className="flex flex-wrap gap-3">
            <Button kind="danger" disabled={remove.isPending} onClick={() => leaving && remove.mutate(leaving)}>Remove</Button>
            <Button kind="plain" onClick={() => setLeaving(null)}>Keep</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
