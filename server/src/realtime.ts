import type { Response } from 'express';

interface SseClient {
  id: string;
  userId: string;
  role: string;
  res: Response;
}

const clients: SseClient[] = [];

export function addSseClient(client: SseClient): void {
  clients.push(client);
}

export function removeSseClient(id: string): void {
  const idx = clients.findIndex((c) => c.id === id);
  if (idx !== -1) clients.splice(idx, 1);
}

export function broadcastEvent(
  event: string,
  payload: unknown,
  filter?: (client: SseClient) => boolean
): void {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    if (!filter || filter(client)) {
      try {
        client.res.write(data);
      } catch {
        // Ignore broken pipes; cleanup happens on close
      }
    }
  }
}
