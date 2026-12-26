import { useQuery } from '@tanstack/react-query';
import { api, ApiError, type Schemas } from './api/client';

export type Me = Schemas['Me'];

/** The signed-in person, or null. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () =>
      api.get<Me>('/api/auth/me').catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }),
    staleTime: 5 * 60_000,
  });
}

export const roleNames = { OWNER: 'Owner', COUNTER: 'Counter', WORKSHOP: 'Workshop' } as const;
