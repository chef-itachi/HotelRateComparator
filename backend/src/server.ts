import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { env } from './config/env';
import hotelRoutes from './routes/hotelRoutes';
import { closeTemporalClient } from './temporal/client';
import { AppError } from './utils/errors';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.frontendUrl,
    }),
  );
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use(hotelRoutes);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
      });
      return;
    }

    const message = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('Unhandled error:', err);
    res.status(500).json({
      error: message,
      code: 'INTERNAL_ERROR',
    });
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`Hotel Rate Comparator backend listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    console.log('Shutting down HTTP server...');
    server.close();
    await closeTemporalClient();
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}
