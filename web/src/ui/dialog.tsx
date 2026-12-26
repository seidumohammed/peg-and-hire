import { X } from 'lucide-react';
import { Dialog as Base } from 'radix-ui';
import type { ReactNode } from 'react';

type Props = { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode };

export function Dialog({ open, onClose, title, description, children }: Props) {
  return (
    <Base.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Base.Portal>
        <Base.Overlay className="fixed inset-0 bg-ink/45" />
        <Base.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className="fixed inset-x-3 bottom-3 max-h-[92dvh] overflow-y-auto rounded-xl bg-white p-6 shadow-xl sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[30rem] sm:-translate-1/2">
          <div className="mb-4 flex items-start justify-between gap-4">
            <Base.Title className="text-xl font-semibold">{title}</Base.Title>
            <Base.Close className="-m-2 grid size-11 place-items-center rounded-md hover:bg-paper" aria-label="Close">
              <X aria-hidden className="size-5" />
            </Base.Close>
          </div>
          {description && <Base.Description className="mb-4 text-quiet">{description}</Base.Description>}
          {children}
        </Base.Content>
      </Base.Portal>
    </Base.Root>
  );
}
