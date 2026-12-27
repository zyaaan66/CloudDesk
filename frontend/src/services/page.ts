import type { ApiSuccessBody, PaginationMeta } from "@/types/api";

export interface Page<T> {
  rows: T[];
  meta: PaginationMeta;
}

/** Turns a paginated envelope into { rows, meta } with a safe meta fallback. */
export function toPage<T>(body: ApiSuccessBody<T[]>): Page<T> {
  return {
    rows: body.data,
    meta: body.meta ?? {
      current_page: 1,
      per_page: body.data.length,
      total: body.data.length,
      last_page: 1,
    },
  };
}
