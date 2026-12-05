import type { Request, Response } from 'express';
import app, { ensureReady } from '../backend/src/index.js';

export default async function handler(req: Request, res: Response) {
  await ensureReady();
  return app(req, res);
}
