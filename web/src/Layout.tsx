import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { Navigate, NavLink, Outlet } from 'react-router';
import { api } from './api/client';
import { useMe, type Me } from './session';
import { Button } from './ui/button';
import { cn } from './ui/cn';
import { Loading, Problem } from './ui/notice';

const tab = ({ isActive }: { isActive: boolean }) =>
  cn('flex min-h-11 items-center border-b-3 border-transparent px-1 font-medium', isActive && 'border-brand text-brand');

export function Layout() {
  const me = useMe();
  const queries = useQueryClient();
  const signOut = useMutation({
    mutationFn: () => api.post('/api/auth/sign-out'),
    onSuccess: () => {
      // Nothing from this shop may stay on a shared counter computer.
      queries.clear();
      queries.setQueryData(['me'], null);
    },
  });

  if (me.isPending) return <main className="mx-auto max-w-6xl px-4"><Loading /></main>;
  if (me.isError) {
    return (
      <main className="mx-auto max-w-6xl space-y-4 p-4 py-10">
        <Problem error={me.error} />
        <Button onClick={() => me.refetch()}>Try again</Button>
      </main>
    );
  }
  if (!me.data) return <Navigate to="/sign-in" replace />;

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:bg-white focus:p-3">Skip to the page</a>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4">
          <p className="py-3 text-lg font-semibold">{me.data.shop.name}</p>
          <nav aria-label="Main" className="order-last flex w-full gap-5 sm:order-none sm:w-auto">
            <NavLink to="/board" className={tab}>Board</NavLink>
            {me.data.role !== 'WORKSHOP' && <NavLink to="/bookings" className={tab}>Bookings</NavLink>}
            <NavLink to="/equipment" className={tab}>Equipment</NavLink>
            {me.data.role === 'OWNER' && <NavLink to="/staff" className={tab}>Staff</NavLink>}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-quiet sm:inline">{me.data.name}</span>
            <Button kind="quiet" className="px-2" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
              <LogOut aria-hidden className="size-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-8 outline-none">
        <Problem error={signOut.error} />
        <Outlet context={me.data satisfies Me} />
      </main>
    </>
  );
}
