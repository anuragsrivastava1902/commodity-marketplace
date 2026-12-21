import type { PageMeta } from './response';

export interface PageRequest {
  page: number;
  pageSize: number;
}

// Used by every list endpoint. Turns `page` and `pageSize` (already checked by
// paginationQuerySchema) into what the database needs.
export function getPagination({ page, pageSize }: PageRequest) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

// The `meta` part of a list answer. `total` is the count of ALL matching items (not only this page).
export function buildMeta({ page, pageSize }: PageRequest, total: number): PageMeta {
  return { page, pageSize, total };
}
