import type { HotelOffer, HotelSearchResponse, SupplierHotel, SupplierName } from '../types/hotel';

export interface SupplierAttemptResult {
  supplier: SupplierName;
  status: 'ok' | 'failed' | 'timeout';
  hotels: SupplierHotel[];
  errorMessage?: string;
}

/**
 * Compares results from Supplier A and Supplier B and selects the cheapest hotel rate.
 * Ties are broken deterministically in favor of Supplier A, then earlier array order.
 */
export function selectBestHotelRate(results: SupplierAttemptResult[]): HotelSearchResponse {
  const succeeded = results.filter((r) => r.status === 'ok');
  const checkedSuppliers = results.map((r) => r.supplier);

  if (succeeded.length === 0) {
    const reasons = results
      .map((r) => `${r.supplier}: ${r.errorMessage ?? r.status}`)
      .join('; ');
    throw new Error(`All hotel suppliers failed (${reasons})`);
  }

  const notes: string[] = [];
  for (const r of results) {
    if (r.status === 'timeout') {
      notes.push(`${r.supplier} timed out and was skipped.`);
    } else if (r.status === 'failed') {
      notes.push(`${r.supplier} failed (${r.errorMessage ?? 'unknown error'}) and was skipped.`);
    }
  }

  const allOffers: HotelOffer[] = [];
  // Ordering matters for deterministic tie-breaking: Supplier A offers are evaluated first.
  const ordered = [...succeeded].sort((a, b) => a.supplier.localeCompare(b.supplier));

  for (const entry of ordered) {
    for (const hotel of entry.hotels) {
      allOffers.push({
        hotelId: hotel.hotelId,
        name: hotel.name,
        price: hotel.price,
        supplier: entry.supplier,
      });
    }
  }

  if (allOffers.length === 0) {
    return {
      status: 'NO_HOTELS_FOUND',
      message: 'No hotels found',
      bestRate: null,
      checkedSuppliers,
      ...(notes.length > 0 ? { notes } : {}),
    };
  }

  let best = allOffers[0];
  for (let i = 1; i < allOffers.length; i++) {
    const candidate = allOffers[i];
    if (candidate.price < best.price) {
      best = candidate;
    }
  }

  return {
    status: 'FOUND',
    bestRate: best,
    checkedSuppliers,
    ...(notes.length > 0 ? { notes } : {}),
  };
}
