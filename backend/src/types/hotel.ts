export type SupplierName = 'Supplier A' | 'Supplier B';

export interface HotelSearchInput {
  city: string;
  checkIn: string;
  checkOut: string;
  /** Optional simulation hints passed through to mock suppliers during testing/demo. */
  simulateA?: SimulationMode;
  simulateB?: SimulationMode;
  /** Optional per-supplier timeout override in milliseconds (defaults to 5000ms). */
  timeoutMs?: number;
}

export type SimulationMode = 'normal' | 'delay' | 'timeout' | 'empty' | 'error' | 'flaky';

export interface SupplierHotel {
  hotelId: string;
  name: string;
  price: number;
}

export interface HotelOffer extends SupplierHotel {
  supplier: SupplierName;
}

export interface HotelSearchFoundResponse {
  status: 'FOUND';
  bestRate: HotelOffer;
  checkedSuppliers: SupplierName[];
  notes?: string[];
}

export interface HotelSearchEmptyResponse {
  status: 'NO_HOTELS_FOUND';
  message: 'No hotels found';
  bestRate: null;
  checkedSuppliers: SupplierName[];
  notes?: string[];
}

export type HotelSearchResponse = HotelSearchFoundResponse | HotelSearchEmptyResponse;
