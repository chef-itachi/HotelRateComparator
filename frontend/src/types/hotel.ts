export type SupplierName = 'Supplier A' | 'Supplier B';

export interface HotelSearchRequest {
  city: string;
  checkIn: string;
  checkOut: string;
}

export interface HotelOffer {
  hotelId: string;
  name: string;
  price: number;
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
