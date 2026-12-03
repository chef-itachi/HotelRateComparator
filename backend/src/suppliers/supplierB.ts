import type { HotelSearchInput, SupplierHotel } from '../types/hotel';
import { createMockSupplierHandler, fetchFromMockSupplier } from './mockSupplier';

function buildSupplierBHotels(city: string): SupplierHotel[] {
  const normalized = city.trim();
  const key = normalized.toLowerCase();

  if (key === 'paris') {
    return [
      { hotelId: 'supB-par-1', name: 'Hotel Lumiere', price: 172 },
      { hotelId: 'supB-par-2', name: 'Montmartre Boutique', price: 132 },
    ];
  }

  if (key === 'london') {
    return [
      { hotelId: 'supB-lon-1', name: 'Thames Crown Hotel', price: 195 },
      { hotelId: 'supB-lon-2', name: 'Soho Townhouse', price: 178 },
    ];
  }

  return [
    { hotelId: `supB-${key.slice(0, 4)}-1`, name: `${normalized} Harbor View`, price: 129 },
    { hotelId: `supB-${key.slice(0, 4)}-2`, name: `${normalized} Express Inn`, price: 109 },
  ];
}

const supplierBConfig = {
  supplierName: 'Supplier B' as const,
  endpointPath: '/supplierB/hotels',
  defaultDelayMs: 180,
  getHotelsForCity: buildSupplierBHotels,
};

export const mockSupplierBHandler = createMockSupplierHandler(supplierBConfig);

export function fetchSupplierBHotels(
  input: HotelSearchInput,
  signal?: AbortSignal,
): Promise<SupplierHotel[]> {
  return fetchFromMockSupplier(supplierBConfig, input, input.simulateB, signal);
}
