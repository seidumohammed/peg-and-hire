import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api, type Schemas } from '../api/client';
import { roleNames, type Me } from '../session';
import { Button } from '../ui/button';
import { Field } from '../ui/field';
import { fieldErrors, Loading, Problem } from '../ui/notice';
import { Entry } from './Entry';

/** The secret sits after the # so browsers never send it in an address or a log. */
export function JoinPage() {
  const token = useLocation().hash.slice(1);
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [password, setPassword] = useState('');
  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api.post<Schemas['InvitationSummary']>('/api/auth/invitation', { token }),
    refetchOnWindowFocus: false,
  });
  const join = useMutation({
    mutationFn: () => api.post<Me>('/api/auth/invitation/accept', { token, password }),
    onSuccess: (person) => {
      queries.clear();
      queries.setQueryData(['me'], person);
      void navigate('/equipment', { replace: true });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    join.mutate();
  };

  if (invitation.isPending) return <Entry title="Join your shop"><Loading /></Entry>;
  if (invitation.isError) return <Entry title="This link does not work"><Problem error={invitation.error} /></Entry>;
  const { shopName, name, email, role } = invitation.data;
  return (
    <Entry title={`Join ${shopName}`} lead={`Hello ${name}. You are joining as ${roleNames[role].toLowerCase()} staff.`}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Problem error={join.error} />
        <Field label="Email" type="email" autoComplete="username" value={email} readOnly className="bg-paper" />
        <Field label="Choose a password" type="password" autoComplete="new-password" hint="At least 10 characters."
          value={password} error={fieldErrors(join.error).password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" className="w-full" disabled={join.isPending}>{join.isPending ? 'Joining…' : 'Join'}</Button>
      </form>
    </Entry>
  );
}
