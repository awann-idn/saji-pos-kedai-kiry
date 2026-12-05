import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { toNodeHandler } from 'better-auth/node';
import { dbDriver, getDb } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
import { getAuth } from './auth/index.js';
import { requireAuth } from './middleware/auth.js';
import { addSseClient } from './services/realtime.js';
import { posRouter } from './routes/pos.js';
import { kdsRouter } from './routes/kds.js';
import { inventoryRouter } from './routes/inventory.js';
import { customersRouter } from './routes/customers.js';
import { reportsRouter } from './routes/reports.js';
import { settingsRouter } from './routes/settings.js';

export const app = express();
const PORT = Number(process.env.PORT || 3001);

const allowedOrigins = [
  process.env.FRONTEND_URL,
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  'http://localhost:5173',
  'http://localhost:1420',
  'tauri://localhost',
  'http://tauri.localhost',
].filter((v): v is string => Boolean(v));

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Initialize DB before handling requests
getDb();

// Better Auth handler MUST be mounted before express.json()
app.all('/api/auth/*splat', toNodeHandler(getAuth()));

app.use(express.json());

let initialized = false;
export async function ensureReady() {
  if (initialized) return;
  await runMigrations();
  await seedDatabase();
  initialized = true;
}

app.use(async (_req, _res, next) => {
  await ensureReady();
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'saji-pos-backend',
    store: 'Kedai Kiry',
    dbDriver,
    timestamp: new Date().toISOString(),
  });
});

// Real-time SSE endpoint (Kasir <-> KDS <-> Dashboard Owner)
app.get('/api/events', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const clientId = crypto.randomBytes(6).toString('hex');
  const cleanup = addSseClient(clientId, res);

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    cleanup();
  });
});

// Module Routes
app.use('/api/pos', posRouter);
app.use('/api/kds', kdsRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/customers', customersRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/system', settingsRouter);

if (!process.env.VERCEL) {
  ensureReady()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Saji POS Backend running at http://localhost:${PORT} (driver: ${dbDriver})`);
      });
    })
    .catch((err) => {
      console.error('Failed to start Saji POS Backend:', err);
      process.exit(1);
    });
}

export default app;
