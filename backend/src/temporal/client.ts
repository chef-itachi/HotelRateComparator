import { Client, Connection } from '@temporalio/client';
import { env } from '../config/env';

let cachedClient: Client | null = null;
let pendingClient: Promise<Client> | null = null;

/**
 * Lazily connects and reuses a singleton Temporal Client for the Express API.
 */
export async function getTemporalClient(): Promise<Client> {
  if (cachedClient) {
    return cachedClient;
  }

  if (!pendingClient) {
    pendingClient = Connection.connect({ address: env.temporalAddress })
      .then((connection) => {
        cachedClient = new Client({
          connection,
          namespace: env.temporalNamespace,
        });
        return cachedClient;
      })
      .catch((err) => {
        pendingClient = null;
        throw err;
      });
  }

  return pendingClient;
}

export async function closeTemporalClient(): Promise<void> {
  if (cachedClient) {
    await cachedClient.connection.close();
    cachedClient = null;
    pendingClient = null;
  }
}
