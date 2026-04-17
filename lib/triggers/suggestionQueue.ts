// In-memory SSE pub/sub
// NOTE: Requires single Node.js process — not suitable for serverless deployment

import { logger } from "../utils/logger";

type SSEController = ReadableStreamDefaultController<Uint8Array>;

const clients = new Set<SSEController>();

export interface SSEEvent {
  type: "ride" | "food" | "system";
  action: "new" | "expired" | "resolved" | "evaluation_complete";
  suggestionId?: string;
  suggestion?: unknown;
  message?: string;
  evaluation?: {
    rideCount: number;
    foodCount: number;
    suggestionGenerated: boolean;
    message?: string;
  };
}

export function registerClient(controller: SSEController): () => void {
  clients.add(controller);
  logger.debug("suggestionQueue", `Client registered. Total: ${clients.size}`);

  return () => {
    clients.delete(controller);
    logger.debug("suggestionQueue", `Client removed. Total: ${clients.size}`);
  };
}

export function broadcast(event: SSEEvent): void {
  const data = `event: suggestion\ndata: ${JSON.stringify(event)}\n\n`;
  const encoded = new TextEncoder().encode(data);

  const dead: SSEController[] = [];

  for (const ctrl of Array.from(clients)) {
    try {
      ctrl.enqueue(encoded);
    } catch {
      dead.push(ctrl);
    }
  }

  for (const ctrl of dead) {
    clients.delete(ctrl);
  }

  logger.debug("suggestionQueue", `Broadcasted to ${clients.size} clients`);
}

export function getClientCount(): number {
  return clients.size;
}
