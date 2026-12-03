import type { HotelSearchRequest, HotelSearchResponse } from '../types/hotel';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

export async function searchHotels(
  payload: HotelSearchRequest,
  signal?: AbortSignal,
): Promise<HotelSearchResponse> {
  const response = await fetch(`${API_BASE_URL}/api/search-hotels`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  });

  const body = (await response.json().catch(() => null)) as
    | (HotelSearchResponse & { error?: string })
    | { error?: string }
    | null;

  if (!response.ok) {
    throw new Error(body?.error ?? `Request failed with status ${response.status}`);
  }

  if (!body) {
    throw new Error('Received an empty response from the server');
  }

  return body as HotelSearchResponse;
}
