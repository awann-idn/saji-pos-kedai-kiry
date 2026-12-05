import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins';
import { getDb } from '../db/index.js';
import * as schema from '../db/schema.js';

let authInstance: ReturnType<typeof createAuth> | null = null;

function createAuth() {
  const baseUrl =
    process.env.BETTER_AUTH_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'http://localhost:3001');

  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema,
    }),
    secret: process.env.BETTER_AUTH_SECRET || 'saji-pos-kedai-kiry-dev-secret-2026',
    baseURL: baseUrl,
    trustedOrigins: [
      process.env.FRONTEND_URL,
      process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : undefined,
      process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
      'http://localhost:5173',
      'http://localhost:1420',
      'tauri://localhost',
      'http://tauri.localhost',
    ].filter((v): v is string => Boolean(v)),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: 'kasir',
          input: true,
        },
        pin: {
          type: 'string',
          required: false,
          input: true,
        },
      },
    },
    plugins: [bearer()],
  });
}

export function getAuth() {
  if (!authInstance) {
    authInstance = createAuth();
  }
  return authInstance;
}
