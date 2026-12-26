import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router';
import { api } from '../api/client';
import { useMe, type Me } from '../session';
import { Button } from '../ui/button';
import { Field } from '../ui/field';
import { fieldErrors, Problem } from '../ui/notice';
import { Entry } from './Entry';

export function SignInPage() {
  const queries = useQueryClient();
  const me = useMe();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const signIn = useMutation({
    mutationFn: () => api.post<Me>('/api/auth/sign-in', { email, password }),
    onSuccess: (person) => queries.setQueryData(['me'], person),
  });
  const wrong = fieldErrors(signIn.error);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    signIn.mutate();
  };
  if (me.data) return <Navigate to="/equipment" replace />;

  return (
    <Entry title="Sign in" lead={<>New here? <Link to="/sign-up" className="font-medium text-brand underline">Set up your shop</Link></>}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Problem error={signIn.error} />
        <Field label="Email" type="email" autoComplete="username" value={email} error={wrong.email}
          onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" value={password} error={wrong.password}
          onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" className="w-full" disabled={signIn.isPending}>
          {signIn.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </Entry>
  );
}
