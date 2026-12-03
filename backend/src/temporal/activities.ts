import { Context } from '@temporalio/activity';
import { fetchSupplierAHotels } from '../suppliers/supplierA';
import { fetchSupplierBHotels } from '../suppliers/supplierB';
import type { HotelSearchInput, SupplierHotel } from '../types/hotel';

/**
 * Runs a supplier HTTP fetch with periodic heartbeats so Temporal cancellation
 * propagates immediately to the in-flight AbortSignal.
 */
async function runWithHeartbeat<T>(fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctx = Context.current();
  const heartbeatTimer = setInterval(() => {
    ctx.heartbeat();
  }, 500);

  try {
    return await fn(ctx.cancellationSignal);
  } finally {
    clearInterval(heartbeatTimer);
  }
}

export async function fetchFromSupplierA(input: HotelSearchInput): Promise<SupplierHotel[]> {
  return runWithHeartbeat((signal) => fetchSupplierAHotels(input, signal));
}

export async function fetchFromSupplierB(input: HotelSearchInput): Promise<SupplierHotel[]> {
  return runWithHeartbeat((signal) => fetchSupplierBHotels(input, signal));
}
