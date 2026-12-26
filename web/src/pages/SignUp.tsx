import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router';
import { api } from '../api/client';
import { useMe, type Me } from '../session';
import { Button } from '../ui/button';
import { Field, Select } from '../ui/field';
import { fieldErrors, Problem } from '../ui/notice';
import { Entry } from './Entry';

const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
const zones = [...new Set([here, ...Intl.supportedValuesOf('timeZone')])];
const currencyNames = new Intl.DisplayNames(undefined, { type: 'currency' });
const common = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];
const others = Intl.supportedValuesOf('currency').filter((code) => !common.includes(code));

export function SignUpPage() {
  const queries = useQueryClient();
  const me = useMe();
  const [form, setForm] = useState({ shopName: '', timeZone: here, currency: '', name: '', email: '', password: '' });
  const set = (key: keyof typeof form) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((old) => ({ ...old, [key]: event.target.value }));
  const signUp = useMutation({
    mutationFn: () => api.post<Me>('/api/auth/sign-up', form),
    onSuccess: (person) => queries.setQueryData(['me'], person),
  });
  const wrong = fieldErrors(signUp.error);
  const currencyOptions = useMemo(
    () => [common, others].map((group, i) => (
      <optgroup key={i} label={i ? 'All currencies' : 'Common'}>
        {group.map((code) => <option key={code} value={code}>{code} · {currencyNames.of(code)}</option>)}
      </optgroup>
    )), []);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    signUp.mutate();
  };
  if (me.data) return <Navigate to="/equipment" replace />;

  return (
    <Entry title="Set up your shop" lead={<>Already have an account? <Link to="/sign-in" className="font-medium text-brand underline">Sign in</Link></>}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Problem error={signUp.error} />
        <Field label="Shop name" autoComplete="organization" value={form.shopName} error={wrong.shopName} onChange={set('shopName')} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Currency" value={form.currency} error={wrong.currency} onChange={set('currency')}>
            <option value="">Choose one</option>
            {currencyOptions}
          </Select>
          <Select label="Time zone" value={form.timeZone} error={wrong.timeZone} onChange={set('timeZone')}>
            {zones.map((zone) => <option key={zone}>{zone}</option>)}
          </Select>
        </div>
        <Field label="Your name" autoComplete="name" value={form.name} error={wrong.name} onChange={set('name')} />
        <Field label="Email" type="email" autoComplete="username" value={form.email} error={wrong.email} onChange={set('email')} />
        <Field label="Password" type="password" autoComplete="new-password" hint="At least 10 characters."
          value={form.password} error={wrong.password} onChange={set('password')} />
        <Button type="submit" className="w-full" disabled={signUp.isPending}>
          {signUp.isPending ? 'Setting up…' : 'Set up shop'}
        </Button>
      </form>
    </Entry>
  );
}
