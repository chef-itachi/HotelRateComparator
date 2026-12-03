import { Request, Response } from 'express';
import { env } from '../config/env';
import type { HotelSearchInput, SimulationMode, SupplierHotel, SupplierName } from '../types/hotel';

export interface MockSupplierConfig {
  supplierName: SupplierName;
  endpointPath: string;
  defaultDelayMs: number;
  getHotelsForCity: (city: string) => SupplierHotel[];
}

const flakyAttempts = new Map<string, number>();

function delayWithAbort(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }

    const timer = setTimeout(() => {
      cleanup();
      resolve(true);
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      resolve(false);
    };

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function resolveMode(modeParam: unknown, city: string): SimulationMode {
  if (
    modeParam === 'delay' ||
    modeParam === 'timeout' ||
    modeParam === 'empty' ||
    modeParam === 'error' ||
    modeParam === 'flaky' ||
    modeParam === 'normal'
  ) {
    return modeParam;
  }

  if (env.simulateRandomVariance) {
    const roll = Math.random();
    if (roll < 0.1) return 'error';
    if (roll < 0.2) return 'empty';
    if (roll < 0.3) return 'delay';
  }

  const lower = city.trim().toLowerCase();
  if (lower === 'emptycity') return 'empty';
  if (lower === 'errorcity') return 'error';

  return 'normal';
}

/**
 * Builds an Express handler for a mock supplier endpoint with configurable delays, timeouts,
 * empty payloads, transient 503s (flaky), and 500 server errors.
 */
export function createMockSupplierHandler(config: MockSupplierConfig) {
  return async function mockSupplierHandler(req: Request, res: Response): Promise<void> {
    const city = String(req.query.city ?? '').trim();
    const checkIn = String(req.query.checkIn ?? '');
    const checkOut = String(req.query.checkOut ?? '');

    if (!city) {
      res.status(400).json({ error: 'city query parameter is required' });
      return;
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const mode = resolveMode(req.query.mode, city);
    const waitMs =
      mode === 'delay' ? 1200 : mode === 'timeout' ? 7000 : config.defaultDelayMs;

    const completed = await delayWithAbort(waitMs, abortController.signal);
    if (!completed || res.writableEnded) {
      return;
    }

    if (mode === 'error') {
      res.status(500).json({ error: `${config.supplierName} upstream server error` });
      return;
    }

    if (mode === 'flaky') {
      const attemptKey = `${config.supplierName}:${city}:${checkIn}:${checkOut}`;
      const count = (flakyAttempts.get(attemptKey) ?? 0) + 1;
      flakyAttempts.set(attemptKey, count);
      if (count < 3) {
        res.status(503).json({ error: `${config.supplierName} temporary outage (attempt ${count})` });
        return;
      }
      flakyAttempts.delete(attemptKey);
    }

    if (mode === 'empty') {
      res.json([]);
      return;
    }

    res.json(config.getHotelsForCity(city));
  };
}

/**
 * Fetches normalized hotel rates from a mock supplier HTTP endpoint.
 * Intended to be called from Temporal activities, never directly from workflows.
 */
export async function fetchFromMockSupplier(
  config: Pick<MockSupplierConfig, 'supplierName' | 'endpointPath'>,
  input: HotelSearchInput,
  mode?: SimulationMode,
  signal?: AbortSignal,
): Promise<SupplierHotel[]> {
  const params = new URLSearchParams({
    city: input.city,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
  });

  if (mode) {
    params.set('mode', mode);
  }

  const response = await fetch(`${env.supplierBaseUrl}${config.endpointPath}?${params.toString()}`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    throw new Error(`${config.supplierName} responded with HTTP ${response.status}`);
  }

  const data = (await response.json()) as SupplierHotel[];
  return Array.isArray(data) ? data : [];
}
