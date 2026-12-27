// Response envelopes defined by the API contract (Stage 2.3, section 3).

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface PaginationLinks {
  first: string | null;
  last: string | null;
  prev: string | null;
  next: string | null;
}

export interface ApiSuccessBody<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
  links?: PaginationLinks;
}

/** Validation errors keyed by field name, for example { email: ["..."] }. */
export type ApiFieldErrors = Record<string, string[]>;

export interface ApiErrorBody {
  success: false;
  message: string;
  errors: ApiFieldErrors | null;
}
