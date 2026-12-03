import { NativeConnection, Worker } from '@temporalio/worker';
import { env } from '../config/env';
import * as activities from './activities';

async function runWorker(): Promise<void> {
  const connection = await NativeConnection.connect({
    address: env.temporalAddress,
  });

  const worker = await Worker.create({
    connection,
    namespace: env.temporalNamespace,
    taskQueue: env.temporalTaskQueue,
    workflowsPath: require.resolve('./workflows'),
    activities,
  });

  const shutdown = () => {
    console.log('Shutting down Temporal worker...');
    worker.shutdown();
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  console.log(
    `Temporal worker listening on task queue "${env.temporalTaskQueue}" (server: ${env.temporalAddress})`,
  );

  try {
    await worker.run();
  } finally {
    await connection.close();
  }
}

runWorker().catch((err) => {
  console.error('Temporal worker failed:', err);
  process.exit(1);
});
