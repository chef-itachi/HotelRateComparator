import { randomUUID } from 'node:crypto';
import { WorkflowFailedError } from '@temporalio/client';
import { z } from 'zod';
import { env } from '../config/env';
import { getTemporalClient } from '../temporal/client';
import { compareHotelRatesWorkflow } from '../temporal/workflows';
import type { HotelSearchInput, HotelSearchResponse } from '../types/hotel';
import { BadGatewayError, RequestCancelledError, ValidationError } from '../utils/errors';

const simulationModeSchema = z.enum(['normal', 'delay', 'timeout', 'empty', 'error', 'flaky']);

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const hotelSearchSchema = z
  .object({
    city: z.string().trim().min(1, 'City is required'),
    checkIn: z
      .string()
      .regex(isoDateRegex, 'Check-in date must be in YYYY-MM-DD format')
      .refine((val) => !Number.isNaN(Date.parse(val)), 'Check-in date is invalid'),
    checkOut: z
      .string()
      .regex(isoDateRegex, 'Check-out date must be in YYYY-MM-DD format')
      .refine((val) => !Number.isNaN(Date.parse(val)), 'Check-out date is invalid'),
    simulateA: simulationModeSchema.optional(),
    simulateB: simulationModeSchema.optional(),
  })
  .refine((data) => data.checkOut > data.checkIn, {
    message: 'Check-out date must be after check-in date',
    path: ['checkOut'],
  });

export function validateSearchInput(payload: unknown): HotelSearchInput {
  const parsed = hotelSearchSchema.safeParse(payload);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new ValidationError(firstIssue?.message ?? 'Invalid hotel search parameters', parsed.error.issues);
  }
  return parsed.data;
}

/**
 * Starts the Temporal hotel comparison workflow and cancels it if the caller's AbortSignal fires mid-way.
 */
export async function searchHotels(
  input: HotelSearchInput,
  signal?: AbortSignal,
): Promise<HotelSearchResponse> {
  if (signal?.aborted) {
    throw new RequestCancelledError();
  }

  const client = await getTemporalClient();
  const workflowId = `hotel-search-${randomUUID()}`;

  const workflowInput: HotelSearchInput = {
    ...input,
    timeoutMs: input.timeoutMs ?? env.supplierTimeoutMs,
  };

  const handle = await client.workflow.start(compareHotelRatesWorkflow, {
    taskQueue: env.temporalTaskQueue,
    workflowId,
    args: [workflowInput],
  });

  const onAbort = () => {
    void handle.cancel().catch(() => undefined);
  };

  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    return await handle.result();
  } catch (err) {
    if (signal?.aborted) {
      throw new RequestCancelledError();
    }

    if (err instanceof WorkflowFailedError) {
      const causeMsg = err.cause instanceof Error ? err.cause.message : err.message;
      if (causeMsg.toLowerCase().includes('cancel')) {
        throw new RequestCancelledError();
      }
      throw new BadGatewayError(causeMsg);
    }

    throw err;
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}
