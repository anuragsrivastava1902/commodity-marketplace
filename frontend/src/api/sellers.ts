import { api } from './client';
import type { Listing } from './listings';

// One seller as a stranger may see it (Step 2.2). `phone` is null for a visitor.
export interface Seller {
  id: string;
  name: string;
  businessType: Listing['seller']['businessType'];
  phone: string | null;
  location: Listing['seller']['location'];
  memberSince: string;
  openListingsCount: number;
  isMine: boolean;
}

export async function getSeller(id: string, signal?: AbortSignal): Promise<Seller> {
  const { seller } = await api.get<{ seller: Seller }>(
    `/sellers/${encodeURIComponent(id)}`,
    signal,
  );
  return seller;
}
