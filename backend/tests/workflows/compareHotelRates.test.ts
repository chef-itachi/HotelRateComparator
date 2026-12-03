import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Context } from '@temporalio/activity';
import { WorkflowFailedError } from '@temporalio/client';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker, type WorkflowBundleOption } from '@temporalio/worker';
import { compareHotelRatesWorkflow } from '../../src/temporal/workflows';
import type { HotelSearchInput, SupplierHotel } from '../../src/types/hotel';

const execFileAsync = promisify(execFile);

jest.setTimeout(30000);

type ActivityMocks = {
  fetchFromSupplierA: (input: HotelSearchInput) => Promise<SupplierHotel[]>;
  fetchFromSupplierB: (input: HotelSearchInput) => Promise<SupplierHotel[]>;
};

function resolveLocalTemporalCliPath(): string | undefined {
  const localBin = path.join(os.homedir(), '.local', 'bin', 'temporal');
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  return undefined;
}

/**
 * Temporal's Webpack workflow bundler uses dynamic `import()` and `vm` hooks that conflict
 * with Jest's VM context, so we pre-bundle once in a clean Node subprocess for fast tests.
 */
async function buildWorkflowBundleInSubprocess(outPath: string): Promise<WorkflowBundleOption> {
  const workflowsPath = require.resolve('../../src/temporal/workflows');
  const workerPkgDir = path.dirname(require.resolve('@temporalio/worker/package.json'));
  const script = `
    const fs = require('node:fs');
    const { bundleWorkflowCode } = require(${JSON.stringify(workerPkgDir)});
    bundleWorkflowCode({ workflowsPath: ${JSON.stringify(workflowsPath)} })
      .then(({ code }) => fs.writeFileSync(${JSON.stringify(outPath)}, code, 'utf8'))
      .catch((err) => { console.error(err); process.exit(1); });
  `;

  await execFileAsync(process.execPath, ['-e', script], {
    cwd: path.resolve(__dirname, '../..'),
  });

  return { codePath: outPath };
}

describe('compareHotelRatesWorkflow (Temporal workflow scenarios)', () => {
  let testEnv: TestWorkflowEnvironment;
  let workflowBundle: WorkflowBundleOption;
  const bundlePath = path.join(os.tmpdir(), `hotel-workflows-bundle-${process.pid}.js`);

  const sampleInput: HotelSearchInput = {
    city: 'Paris',
    checkIn: '2026-12-10',
    checkOut: '2026-12-12',
  };

  beforeAll(async () => {
    const cliPath = resolveLocalTemporalCliPath();
    [testEnv, workflowBundle] = await Promise.all([
      TestWorkflowEnvironment.createLocal(
        cliPath
          ? {
              server: {
                executable: { type: 'existing-path', path: cliPath },
              },
            }
          : undefined,
      ),
      buildWorkflowBundleInSubprocess(bundlePath),
    ]);
  }, 60000);

  afterAll(async () => {
    await testEnv?.teardown();
    if (fs.existsSync(bundlePath)) {
      fs.unlinkSync(bundlePath);
    }
  });

  async function runWorkflowWithActivities(activities: ActivityMocks) {
    const taskQueue = `test-queue-${randomUUID()}`;
    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue,
      workflowBundle,
      activities,
    });

    return worker.runUntil(
      testEnv.client.workflow.execute(compareHotelRatesWorkflow, {
        taskQueue,
        workflowId: `wf-${randomUUID()}`,
        args: [sampleInput],
      }),
    );
  }

  it('returns Supplier A result when Supplier A is cheaper', async () => {
    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => [{ hotelId: 'a1', name: 'Hotel A', price: 95 }],
      fetchFromSupplierB: async () => [{ hotelId: 'b1', name: 'Hotel B', price: 120 }],
    });

    expect(result).toEqual({
      status: 'FOUND',
      bestRate: { hotelId: 'a1', name: 'Hotel A', price: 95, supplier: 'Supplier A' },
      checkedSuppliers: ['Supplier A', 'Supplier B'],
    });
  });

  it('returns Supplier B result when Supplier B is cheaper', async () => {
    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => [{ hotelId: 'a1', name: 'Hotel A', price: 150 }],
      fetchFromSupplierB: async () => [{ hotelId: 'b1', name: 'Hotel B', price: 110 }],
    });

    expect(result).toEqual({
      status: 'FOUND',
      bestRate: { hotelId: 'b1', name: 'Hotel B', price: 110, supplier: 'Supplier B' },
      checkedSuppliers: ['Supplier A', 'Supplier B'],
    });
  });

  it('picks Supplier A deterministically when both suppliers return the same rate', async () => {
    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => [{ hotelId: 'a1', name: 'Same Rate Hotel', price: 130 }],
      fetchFromSupplierB: async () => [{ hotelId: 'b1', name: 'Same Rate Hotel', price: 130 }],
    });

    expect(result.status).toBe('FOUND');
    if (result.status === 'FOUND') {
      expect(result.bestRate.supplier).toBe('Supplier A');
      expect(result.bestRate.hotelId).toBe('a1');
    }
  });

  it('returns Supplier B result when Supplier A fails all retries', async () => {
    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => {
        throw new Error('Supplier A 500 Internal Server Error');
      },
      fetchFromSupplierB: async () => [{ hotelId: 'b1', name: 'Hotel B', price: 140 }],
    });

    expect(result.status).toBe('FOUND');
    if (result.status === 'FOUND') {
      expect(result.bestRate.supplier).toBe('Supplier B');
      expect(result.bestRate.price).toBe(140);
      expect(result.notes?.length).toBe(1);
    }
  });

  it('fails the workflow when both suppliers fail', async () => {
    await expect(
      runWorkflowWithActivities({
        fetchFromSupplierA: async () => {
          throw new Error('Supplier A down');
        },
        fetchFromSupplierB: async () => {
          throw new Error('Supplier B down');
        },
      }),
    ).rejects.toThrow(WorkflowFailedError);
  });

  it('uses available result when one supplier returns an empty list', async () => {
    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => [],
      fetchFromSupplierB: async () => [{ hotelId: 'b1', name: 'Available Hotel', price: 160 }],
    });

    expect(result.status).toBe('FOUND');
    if (result.status === 'FOUND') {
      expect(result.bestRate.supplier).toBe('Supplier B');
      expect(result.bestRate.name).toBe('Available Hotel');
    }
  });

  it('returns "No hotels found" when both suppliers return empty lists', async () => {
    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => [],
      fetchFromSupplierB: async () => [],
    });

    expect(result).toEqual({
      status: 'NO_HOTELS_FOUND',
      message: 'No hotels found',
      bestRate: null,
      checkedSuppliers: ['Supplier A', 'Supplier B'],
    });
  });

  it('cancels a slow supplier (>5s) and proceeds with the fast supplier result', async () => {
    let slowActivityCancelled = false;

    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => {
        const ctx = Context.current();
        return new Promise<SupplierHotel[]>((resolve) => {
          const timer = setTimeout(() => {
            resolve([{ hotelId: 'a-late', name: 'Too Late Hotel', price: 50 }]);
          }, 8000);

          const heartbeat = setInterval(() => {
            ctx.heartbeat();
          }, 250);

          ctx.cancellationSignal.addEventListener(
            'abort',
            () => {
              slowActivityCancelled = true;
              clearTimeout(timer);
              clearInterval(heartbeat);
              resolve([]);
            },
            { once: true },
          );
        });
      },
      fetchFromSupplierB: async () => [{ hotelId: 'b1', name: 'Fast Hotel', price: 145 }],
    });

    expect(slowActivityCancelled).toBe(true);
    expect(result.status).toBe('FOUND');
    if (result.status === 'FOUND') {
      expect(result.bestRate).toEqual({
        hotelId: 'b1',
        name: 'Fast Hotel',
        price: 145,
        supplier: 'Supplier B',
      });
      expect(result.notes).toEqual(['Supplier A timed out and was skipped.']);
    }
  });

  it('succeeds when Supplier A fails twice before succeeding on attempt 3', async () => {
    let attempts = 0;

    const result = await runWorkflowWithActivities({
      fetchFromSupplierA: async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new Error(`Transient error #${attempts}`);
        }
        return [{ hotelId: 'a-recovered', name: 'Recovered Hotel', price: 99 }];
      },
      fetchFromSupplierB: async () => [{ hotelId: 'b1', name: 'Backup Hotel', price: 155 }],
    });

    expect(attempts).toBe(3);
    expect(result.status).toBe('FOUND');
    if (result.status === 'FOUND') {
      expect(result.bestRate).toEqual({
        hotelId: 'a-recovered',
        name: 'Recovered Hotel',
        price: 99,
        supplier: 'Supplier A',
      });
    }
  });

  it('stops gracefully when the user cancels the workflow mid-way', async () => {
    const taskQueue = `test-queue-${randomUUID()}`;
    let cancelledActivities = 0;

    const waitUntilCancelledOrDone = async (): Promise<SupplierHotel[]> => {
      const ctx = Context.current();
      return new Promise<SupplierHotel[]>((resolve) => {
        const timer = setTimeout(() => {
          clearInterval(heartbeat);
          resolve([{ hotelId: 'late', name: 'Late', price: 100 }]);
        }, 4000);

        const heartbeat = setInterval(() => {
          ctx.heartbeat();
        }, 150);

        ctx.cancellationSignal.addEventListener(
          'abort',
          () => {
            cancelledActivities += 1;
            clearTimeout(timer);
            clearInterval(heartbeat);
            resolve([]);
          },
          { once: true },
        );
      });
    };

    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue,
      workflowBundle,
      activities: {
        fetchFromSupplierA: waitUntilCancelledOrDone,
        fetchFromSupplierB: waitUntilCancelledOrDone,
      },
    });

    await worker.runUntil(async () => {
      const handle = await testEnv.client.workflow.start(compareHotelRatesWorkflow, {
        taskQueue,
        workflowId: `wf-cancel-${randomUUID()}`,
        args: [sampleInput],
      });

      await new Promise((r) => setTimeout(r, 400));
      await handle.cancel();

      await expect(handle.result()).rejects.toThrow(WorkflowFailedError);
      const description = await handle.describe();
      expect(description.status.name).toBe('CANCELLED');
    });

    expect(cancelledActivities).toBe(2);
  });
});
