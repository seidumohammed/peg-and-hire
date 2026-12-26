import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from './cn';

const look = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 font-medium transition-colors disabled:opacity-60',
  {
    variants: {
      kind: {
        main: 'bg-brand text-white hover:bg-brand-dark',
        plain: 'border border-field bg-white hover:bg-paper',
        quiet: 'text-brand underline-offset-4 hover:underline',
        danger: 'bg-late text-white hover:bg-[#7f1e18]',
      },
    },
    defaultVariants: { kind: 'main' },
  },
);

type Props = ComponentProps<'button'> & VariantProps<typeof look> & { asChild?: boolean };

export function Button({ kind, asChild, className, type = 'button', ...rest }: Props) {
  if (asChild) return <Slot.Root className={cn(look({ kind }), className)} {...rest} />;
  return <button type={type} className={cn(look({ kind }), className)} {...rest} />;
}
