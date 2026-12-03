import http from 'node:http';
import request from 'supertest';
import { createApp } from '../../src/server';
import * as hotelService from '../../src/services/hotelService';
import { BadGatewayError, RequestCancelledError } from '../../src/utils/errors';

describe('Express API routes', () => {
  const app = createApp();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  describe('Mock Supplier Endpoints', () => {
    it('GET /supplierA/hotels returns hotel list with hotelId, name, and price', async () => {
      const res = await request(app).get('/supplierA/hotels').query({ city: 'Paris' });
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0]).toEqual(
        expect.objectContaining({
          hotelId: expect.any(String),
          name: expect.any(String),
          price: expect.any(Number),
        }),
      );
    });

    it('GET /supplierB/hotels supports empty and error simulation modes', async () => {
      const emptyRes = await request(app)
        .get('/supplierB/hotels')
        .query({ city: 'Paris', mode: 'empty' });
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body).toEqual([]);

      const errorRes = await request(app)
        .get('/supplierB/hotels')
        .query({ city: 'Paris', mode: 'error' });
      expect(errorRes.status).toBe(500);
    });

    it('GET /supplierA/hotels simulates flaky failure twice then succeeds on 3rd attempt', async () => {
      const query = { city: 'FlakyTestCity', checkIn: '2026-12-10', checkOut: '2026-12-12', mode: 'flaky' };

      const first = await request(app).get('/supplierA/hotels').query(query);
      const second = await request(app).get('/supplierA/hotels').query(query);
      const third = await request(app).get('/supplierA/hotels').query(query);

      expect(first.status).toBe(503);
      expect(second.status).toBe(503);
      expect(third.status).toBe(200);
      expect(Array.isArray(third.body)).toBe(true);
      expect(third.body.length).toBeGreaterThan(0);
    });
  });

  describe('POST /api/search-hotels', () => {
    it('returns 400 when input validation fails', async () => {
      const res = await request(app).post('/api/search-hotels').send({
        city: '',
        checkIn: '2026-12-10',
        checkOut: '2026-12-09',
      });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('returns 200 with best hotel rate when search succeeds', async () => {
      jest.spyOn(hotelService, 'searchHotels').mockResolvedValue({
        status: 'FOUND',
        bestRate: {
          hotelId: 'supB-par-2',
          name: 'Montmartre Boutique',
          price: 132,
          supplier: 'Supplier B',
        },
        checkedSuppliers: ['Supplier A', 'Supplier B'],
      });

      const res = await request(app).post('/api/search-hotels').send({
        city: 'Paris',
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
      });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('FOUND');
      expect(res.body.bestRate).toEqual({
        hotelId: 'supB-par-2',
        name: 'Montmartre Boutique',
        price: 132,
        supplier: 'Supplier B',
      });
    });

    it('returns 200 with "No hotels found" when both suppliers are empty', async () => {
      jest.spyOn(hotelService, 'searchHotels').mockResolvedValue({
        status: 'NO_HOTELS_FOUND',
        message: 'No hotels found',
        bestRate: null,
        checkedSuppliers: ['Supplier A', 'Supplier B'],
      });

      const res = await request(app).post('/api/search-hotels').send({
        city: 'EmptyCity',
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
      });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        status: 'NO_HOTELS_FOUND',
        message: 'No hotels found',
        bestRate: null,
        checkedSuppliers: ['Supplier A', 'Supplier B'],
      });
    });

    it('returns 502 when both suppliers fail', async () => {
      jest
        .spyOn(hotelService, 'searchHotels')
        .mockRejectedValue(new BadGatewayError('All hotel suppliers failed'));

      const res = await request(app).post('/api/search-hotels').send({
        city: 'ErrorCity',
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
      });

      expect(res.status).toBe(502);
      expect(res.body).toEqual({
        error: 'All hotel suppliers failed',
        code: 'SUPPLIERS_UNAVAILABLE',
      });
    });

    it('supports GET /api/search-hotels with query parameters', async () => {
      jest.spyOn(hotelService, 'searchHotels').mockResolvedValue({
        status: 'FOUND',
        bestRate: {
          hotelId: 'supA-lon-2',
          name: 'Bloomsbury Stay',
          price: 165,
          supplier: 'Supplier A',
        },
        checkedSuppliers: ['Supplier A', 'Supplier B'],
      });

      const res = await request(app).get('/api/search-hotels').query({
        city: 'London',
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
      });

      expect(res.status).toBe(200);
      expect(res.body.bestRate.name).toBe('Bloomsbury Stay');
    });

    it('aborts the searchHotels signal when the HTTP client disconnects mid-request', async () => {
      let observedSignal: AbortSignal | undefined;
      let abortedSeen = false;

      jest.spyOn(hotelService, 'searchHotels').mockImplementation((_input, signal) => {
        observedSignal = signal;
        return new Promise((_resolve, reject) => {
          signal?.addEventListener(
            'abort',
            () => {
              abortedSeen = true;
              reject(new RequestCancelledError());
            },
            { once: true },
          );
        });
      });

      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Expected ephemeral TCP port');
      }

      const clientAbort = new AbortController();
      setTimeout(() => clientAbort.abort(), 80);

      await expect(
        fetch(`http://127.0.0.1:${address.port}/api/search-hotels`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            city: 'Paris',
            checkIn: '2026-12-10',
            checkOut: '2026-12-12',
          }),
          signal: clientAbort.signal,
        }),
      ).rejects.toThrow();

      await new Promise((r) => setTimeout(r, 80));
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );

      expect(observedSignal?.aborted).toBe(true);
      expect(abortedSeen).toBe(true);
    });
  });
});
