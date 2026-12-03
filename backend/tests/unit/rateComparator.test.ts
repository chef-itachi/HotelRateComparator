import { validateSearchInput } from '../../src/services/hotelService';
import { selectBestHotelRate, type SupplierAttemptResult } from '../../src/utils/rateComparator';
import { ValidationError } from '../../src/utils/errors';

describe('selectBestHotelRate (unit scenarios)', () => {
  it('returns Supplier A result when Supplier A is cheaper', () => {
    const results: SupplierAttemptResult[] = [
      {
        supplier: 'Supplier A',
        status: 'ok',
        hotels: [{ hotelId: 'a1', name: 'Grand Alpha', price: 110 }],
      },
      {
        supplier: 'Supplier B',
        status: 'ok',
        hotels: [{ hotelId: 'b1', name: 'Grand Beta', price: 150 }],
      },
    ];

    const response = selectBestHotelRate(results);
    expect(response).toEqual({
      status: 'FOUND',
      bestRate: {
        hotelId: 'a1',
        name: 'Grand Alpha',
        price: 110,
        supplier: 'Supplier A',
      },
      checkedSuppliers: ['Supplier A', 'Supplier B'],
    });
  });

  it('returns Supplier B result when Supplier B is cheaper', () => {
    const results: SupplierAttemptResult[] = [
      {
        supplier: 'Supplier A',
        status: 'ok',
        hotels: [{ hotelId: 'a1', name: 'Grand Alpha', price: 180 }],
      },
      {
        supplier: 'Supplier B',
        status: 'ok',
        hotels: [{ hotelId: 'b1', name: 'Grand Beta', price: 125 }],
      },
    ];

    const response = selectBestHotelRate(results);
    expect(response).toEqual({
      status: 'FOUND',
      bestRate: {
        hotelId: 'b1',
        name: 'Grand Beta',
        price: 125,
        supplier: 'Supplier B',
      },
      checkedSuppliers: ['Supplier A', 'Supplier B'],
    });
  });

  it('picks Supplier A deterministically when both suppliers return the same rate', () => {
    const results: SupplierAttemptResult[] = [
      {
        supplier: 'Supplier B',
        status: 'ok',
        hotels: [{ hotelId: 'b1', name: 'Equal Stay', price: 140 }],
      },
      {
        supplier: 'Supplier A',
        status: 'ok',
        hotels: [{ hotelId: 'a1', name: 'Equal Stay', price: 140 }],
      },
    ];

    const response = selectBestHotelRate(results);
    expect(response.status).toBe('FOUND');
    if (response.status === 'FOUND') {
      expect(response.bestRate.supplier).toBe('Supplier A');
      expect(response.bestRate.hotelId).toBe('a1');
      expect(response.bestRate.price).toBe(140);
    }
  });

  it('returns Supplier B result when Supplier A fails', () => {
    const results: SupplierAttemptResult[] = [
      {
        supplier: 'Supplier A',
        status: 'failed',
        hotels: [],
        errorMessage: 'HTTP 500',
      },
      {
        supplier: 'Supplier B',
        status: 'ok',
        hotels: [{ hotelId: 'b1', name: 'Fallback Inn', price: 135 }],
      },
    ];

    const response = selectBestHotelRate(results);
    expect(response.status).toBe('FOUND');
    if (response.status === 'FOUND') {
      expect(response.bestRate.supplier).toBe('Supplier B');
      expect(response.bestRate.price).toBe(135);
      expect(response.notes).toEqual(['Supplier A failed (HTTP 500) and was skipped.']);
    }
  });

  it('throws an error when both suppliers fail', () => {
    const results: SupplierAttemptResult[] = [
      {
        supplier: 'Supplier A',
        status: 'failed',
        hotels: [],
        errorMessage: 'HTTP 500',
      },
      {
        supplier: 'Supplier B',
        status: 'timeout',
        hotels: [],
        errorMessage: 'Timed out after 5000ms',
      },
    ];

    expect(() => selectBestHotelRate(results)).toThrow(/All hotel suppliers failed/);
  });

  it('uses available result when one supplier returns an empty list', () => {
    const results: SupplierAttemptResult[] = [
      {
        supplier: 'Supplier A',
        status: 'ok',
        hotels: [],
      },
      {
        supplier: 'Supplier B',
        status: 'ok',
        hotels: [{ hotelId: 'b1', name: 'Only Available Hotel', price: 160 }],
      },
    ];

    const response = selectBestHotelRate(results);
    expect(response.status).toBe('FOUND');
    if (response.status === 'FOUND') {
      expect(response.bestRate.supplier).toBe('Supplier B');
      expect(response.bestRate.name).toBe('Only Available Hotel');
    }
  });

  it('returns "No hotels found" when both suppliers return empty lists', () => {
    const results: SupplierAttemptResult[] = [
      { supplier: 'Supplier A', status: 'ok', hotels: [] },
      { supplier: 'Supplier B', status: 'ok', hotels: [] },
    ];

    const response = selectBestHotelRate(results);
    expect(response).toEqual({
      status: 'NO_HOTELS_FOUND',
      message: 'No hotels found',
      bestRate: null,
      checkedSuppliers: ['Supplier A', 'Supplier B'],
    });
  });
});

describe('validateSearchInput', () => {
  it('accepts valid search parameters', () => {
    const input = validateSearchInput({
      city: '  Paris ',
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
    });

    expect(input).toEqual({
      city: 'Paris',
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
    });
  });

  it('rejects missing city', () => {
    expect(() =>
      validateSearchInput({
        city: '   ',
        checkIn: '2026-12-10',
        checkOut: '2026-12-12',
      }),
    ).toThrow(ValidationError);
  });

  it('rejects check-out date on or before check-in date', () => {
    expect(() =>
      validateSearchInput({
        city: 'London',
        checkIn: '2026-12-12',
        checkOut: '2026-12-12',
      }),
    ).toThrow(ValidationError);
  });
});
