import { NextFunction, Request, Response } from 'express';
import { searchHotels, validateSearchInput } from '../services/hotelService';

/**
 * Handles POST /api/search-hotels.
 * Validates the search payload and cancels the Temporal workflow if the client disconnects mid-request.
 */
export async function searchHotelsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const abortController = new AbortController();

  const onClientClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };

  res.on('close', onClientClose);

  try {
    const rawPayload = req.method === 'GET' ? req.query : req.body;
    const input = validateSearchInput(rawPayload);
    const result = await searchHotels(input, abortController.signal);

    if (!res.writableEnded && !abortController.signal.aborted) {
      res.status(200).json(result);
    }
  } catch (err) {
    if (!res.writableEnded) {
      next(err);
    }
  } finally {
    res.off('close', onClientClose);
  }
}
