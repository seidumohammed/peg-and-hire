import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, ApiError, type Schemas } from '../api/client';
import { moneyToText, textToMoney } from '../money';
import { Button } from '../ui/button';
import { Field, TextArea } from '../ui/field';
import { fieldErrors, Problem } from '../ui/notice';

type Model = Schemas['ModelView'];

/** Adds a model, or changes the one it is given. */
export function ModelForm({ model, currency, onSaved }: { model?: Model; currency: string; onSaved: (saved: Model) => void }) {
  const [form, setForm] = useState({
    name: model?.name ?? '',
    description: model?.description ?? '',
    prepMinutes: String(model?.prepMinutes ?? 0),
    deposit: moneyToText(model?.depositMinor ?? 0, currency),
  });
  const save = useMutation({
    mutationFn: () => {
      const depositMinor = textToMoney(form.deposit, currency);
      const wrong: Record<string, string> = {};
      if (depositMinor === null) wrong.depositMinor = `Enter an amount such as ${moneyToText(5000, currency)}.`;
      if (!/^\d+$/.test(form.prepMinutes.trim())) wrong.prepMinutes = 'Enter whole minutes, such as 30.';
      if (Object.keys(wrong).length) throw new ApiError(400, 'Please check the marked fields.', wrong);
      const body = { name: form.name, description: form.description, prepMinutes: Number(form.prepMinutes), depositMinor };
      return model
        ? api.put<Model>(`/api/models/${model.id}`, { ...body, version: model.version })
        : api.post<Model>('/api/models', body);
    },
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
      <Field label="Name" hint="The type a customer asks for, such as 18V hammer drill. You add each one you own in the next step." value={form.name} error={wrong.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <TextArea label="Description (optional)" value={form.description} error={wrong.description}
        onChange={(e) => setForm({ ...form, description: e.target.value })} />
      <Field label={`Deposit (${currency})`} inputMode="decimal" value={form.deposit} error={wrong.depositMinor}
        onChange={(e) => setForm({ ...form, deposit: e.target.value })} />
      <Field label="Preparation time in minutes" hint="Time you need to clean and check it before the next customer. Use 0 for none."
        inputMode="numeric" value={form.prepMinutes} error={wrong.prepMinutes}
        onChange={(e) => setForm({ ...form, prepMinutes: e.target.value })} />
      <Button type="submit" className="w-full" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : model ? 'Save changes' : 'Add equipment'}
      </Button>
    </form>
  );
}
