import type { Response } from 'express';

export type RealtimeEventType =
  | 'order:created'
  | 'order:updated'
  | 'kds:updated'
  | 'table:updated'
  | 'menu:updated'
  | 'stock:updated'
  | 'shift:updated';

interface Client {
  id: string;
  res: Response;
}

const clients = new Set<Client>();

export function addSseClient(id: string, res: Response) {
  const client: Client = { id, res };
  clients.add(client);
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId: id, ts: Date.now() })}\n\n`);
  return () => {
    clients.delete(client);
  };
}

export function broadcastEvent(event: RealtimeEventType, payload: Record<string, unknown>) {
  const data = JSON.stringify({ event, payload, ts: Date.now() });
  for (const client of clients) {
    try {
      client.res.write(`event: ${event}\ndata: ${data}\n\n`);
    } catch {
      clients.delete(client);
    }
  }
}
