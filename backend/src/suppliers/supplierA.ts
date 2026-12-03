import type { HotelSearchInput, SupplierHotel } from '../types/hotel';
import { createMockSupplierHandler, fetchFromMockSupplier } from './mockSupplier';

function buildSupplierAHotels(city: string): SupplierHotel[] {
  const normalized = city.trim();
  const key = normalized.toLowerCase();

  if (key === 'paris') {
    return [
      { hotelId: 'supA-par-1', name: 'Hotel Lumiere', price: 185 },
      { hotelId: 'supA-par-2', name: 'Seine Riverside Inn', price: 145 },
    ];
  }

  if (key === 'london') {
    return [
      { hotelId: 'supA-lon-1', name: 'Thames Crown Hotel', price: 210 },
      { hotelId: 'supA-lon-2', name: 'Bloomsbury Stay', price: 165 },
    ];
  }

  return [
    { hotelId: `supA-${key.slice(0, 4)}-1`, name: `${normalized} Grand Plaza`, price: 140 },
    { hotelId: `supA-${key.slice(0, 4)}-2`, name: `${normalized} Central Suites`, price: 118 },
  ];
}

const supplierAConfig = {
  supplierName: 'Supplier A' as const,
  endpointPath: '/supplierA/hotels',
  defaultDelayMs: 120,
  getHotelsForCity: buildSupplierAHotels,
};

export const mockSupplierAHandler = createMockSupplierHandler(supplierAConfig);

export function fetchSupplierAHotels(
  input: HotelSearchInput,
  signal?: AbortSignal,
): Promise<SupplierHotel[]> {
  return fetchFromMockSupplier(supplierAConfig, input, input.simulateA, signal);
}
