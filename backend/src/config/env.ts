import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const port = Number(process.env.PORT ?? 3000);

export const env = {
  port: Number.isNaN(port) ? 3000 : port,
  temporalAddress: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233',
  temporalNamespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
  temporalTaskQueue: process.env.TEMPORAL_TASK_QUEUE ?? 'hotel-search-queue',
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  supplierBaseUrl: process.env.SUPPLIER_BASE_URL ?? `http://localhost:${Number.isNaN(port) ? 3000 : port}`,
  supplierTimeoutMs: Number(process.env.SUPPLIER_TIMEOUT_MS ?? 5000),
  simulateRandomVariance: process.env.SIMULATE_SUPPLIER_VARIANCE === 'true',
};
