import { createAuthClient } from 'better-auth/react';

const baseURL =
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' && import.meta.env.PROD
    ? window.location.origin
    : 'http://localhost:3001');

export const authClient = createAuthClient({
  baseURL,
  fetchOptions: {
    credentials: 'include',
  },
});

export const { useSession, signIn, signOut } = authClient;
