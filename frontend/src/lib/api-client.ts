import type { ApiFieldErrors, ApiSuccessBody } from "@/types/api";

/**
 * Error thrown for every failed API call.
 *
 * status 0 means the request never reached the API (network error, API not
 * running, blocked by CORS). Any other value is the HTTP status the API sent.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly errors: ApiFieldErrors | null;

  constructor(init: {
    status: number;
    message: string;
    errors?: ApiFieldErrors | null;
  }) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.errors = init.errors ?? null;
  }
}

const DEFAULT_DEVELOPMENT_API_URL = "http://localhost:8000/api/v1";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * The CSRF token lives in memory only (never in localStorage/sessionStorage).
 * It is issued by POST /auth/login and GET /auth/me and sent back as the
 * X-CSRF-Token header on every unsafe request.
 */
let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers the callback that runs when a call fails with 401 outside the
 * auth endpoints. The auth provider uses it to drop the session once, without
 * every caller having to handle it.
 */
export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  unauthorizedHandler = handler;
}

/** Endpoints where a 401 is an expected answer, not an expired session. */
const AUTH_PATHS = /^\/?auth\/(login|me|forgot-password|reset-password)/;

function resolveBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  // Convenience for local development only. A production build must be
  // configured explicitly instead of silently calling localhost.
  if (process.env.NODE_ENV === "development") {
    return DEFAULT_DEVELOPMENT_API_URL;
  }
  throw new ApiError({
    status: 0,
    message: "NEXT_PUBLIC_API_URL is not configured.",
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFieldErrors(value: unknown): value is ApiFieldErrors {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (messages) =>
        Array.isArray(messages) &&
        messages.every((message) => typeof message === "string"),
    )
  );
}

export interface ApiRequestOptions extends Omit<
  RequestInit,
  "body" | "credentials" | "method"
> {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Plain objects are sent as JSON. FormData is sent as multipart. */
  body?: unknown;
}

/**
 * Calls the CloudDesk API and returns the success envelope.
 *
 * - Cookies are always included (session authentication, Stage 4).
 * - Failures are normalised into ApiError, using the standard error body
 *   { success: false, message, errors } when the API sent one.
 * - An aborted request rethrows the browser's AbortError unchanged, so callers
 *   can tell a cancellation apart from a real failure.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiSuccessBody<T>> {
  const { body, headers, method = "GET", ...rest } = options;

  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");

  let requestBody: BodyInit | undefined;
  if (body instanceof FormData) {
    // The browser sets the multipart boundary itself.
    requestBody = body;
  } else if (body !== undefined) {
    requestHeaders.set("Content-Type", "application/json");
    requestBody = JSON.stringify(body);
  }

  if (UNSAFE_METHODS.has(method) && csrfToken) {
    requestHeaders.set("X-CSRF-Token", csrfToken);
  }

  const url = `${resolveBaseUrl()}/${path.replace(/^\/+/, "")}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      method,
      headers: requestHeaders,
      body: requestBody,
      credentials: "include",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError({
      status: 0,
      message: "Unable to reach the server. Check that the API is running.",
    });
  }

  // 204 No Content carries no body to parse.
  if (response.status === 204) {
    return { success: true, message: "", data: undefined as T };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !AUTH_PATHS.test(path)) {
      unauthorizedHandler?.();
    }
    const errorBody = isRecord(payload) ? payload : {};
    throw new ApiError({
      status: response.status,
      message:
        typeof errorBody.message === "string"
          ? errorBody.message
          : `Request failed with status ${response.status}.`,
      errors: isFieldErrors(errorBody.errors) ? errorBody.errors : null,
    });
  }

  if (!isRecord(payload) || payload.success !== true) {
    throw new ApiError({
      status: response.status,
      message: "The server returned an unexpected response.",
    });
  }

  return payload as unknown as ApiSuccessBody<T>;
}

/**
 * Downloads a file (for example the CSV report export) and returns it as a
 * Blob together with the file name from Content-Disposition.
 */
export async function apiDownload(
  path: string,
  options: { signal?: AbortSignal } = {},
): Promise<{ blob: Blob; filename: string }> {
  const url = `${resolveBaseUrl()}/${path.replace(/^\/+/, "")}`;
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "include",
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError({
      status: 0,
      message: "Unable to reach the server. Check that the API is running.",
    });
  }

  if (!response.ok) {
    if (response.status === 401) unauthorizedHandler?.();
    let message = `Request failed with status ${response.status}.`;
    try {
      const body: unknown = await response.json();
      if (isRecord(body) && typeof body.message === "string") {
        message = body.message;
      }
    } catch {
      // keep the generic message
    }
    throw new ApiError({ status: response.status, message });
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return { blob: await response.blob(), filename: match?.[1] ?? "download" };
}
