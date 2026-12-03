// Temporal workflows: deterministic orchestration logic bundled separately by Temporal's workflow bundler.
// Do not import Node.js built-ins, network clients, or supplier HTTP modules here; invoke activities via proxyActivities instead.
import {
  ActivityCancellationType,
  ApplicationFailure,
  CancellationScope,
  isCancellation,
  proxyActivities,
} from '@temporalio/workflow';
import type * as activities from './activities';
import type { HotelSearchInput, HotelSearchResponse, SupplierHotel, SupplierName } from '../types/hotel';
import { selectBestHotelRate, type SupplierAttemptResult } from '../utils/rateComparator';

export const SUPPLIER_TIMEOUT_MS = 5000;

const { fetchFromSupplierA, fetchFromSupplierB } = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 seconds',
  cancellationType: ActivityCancellationType.TRY_CANCEL,
  retry: {
    maximumAttempts: 3,
    initialInterval: '100 ms',
    backoffCoefficient: 2,
    maximumInterval: '1 second',
  },
});

async function querySupplierWithTimeout(
  supplier: SupplierName,
  callActivity: () => Promise<SupplierHotel[]>,
  timeoutMs: number,
): Promise<SupplierAttemptResult> {
  try {
    const hotels = await CancellationScope.withTimeout(timeoutMs, callActivity);
    return { supplier, status: 'ok', hotels };
  } catch (err) {
    if (isCancellation(err)) {
      // Propagate cancellation if the workflow itself was cancelled (e.g. client cancelled mid-way).
      if (CancellationScope.current().consideredCancelled) {
        throw err;
      }

      // Otherwise only this supplier's timeout scope expired; cancel slow activity and proceed.
      return {
        supplier,
        status: 'timeout',
        hotels: [],
        errorMessage: `Timed out after ${timeoutMs}ms`,
      };
    }

    const message = err instanceof Error ? err.message : String(err);
    return {
      supplier,
      status: 'failed',
      hotels: [],
      errorMessage: message,
    };
  }
}

export async function compareHotelRatesWorkflow(input: HotelSearchInput): Promise<HotelSearchResponse> {
  const timeoutMs = input.timeoutMs ?? SUPPLIER_TIMEOUT_MS;
  const results = await Promise.all([
    querySupplierWithTimeout('Supplier A', () => fetchFromSupplierA(input), timeoutMs),
    querySupplierWithTimeout('Supplier B', () => fetchFromSupplierB(input), timeoutMs),
  ]);

  try {
    return selectBestHotelRate(results);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'All hotel suppliers failed';
    throw ApplicationFailure.nonRetryable(message, 'SUPPLIERS_UNAVAILABLE');
  }
}
