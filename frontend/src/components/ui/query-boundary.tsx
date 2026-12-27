"use client";

import type { ReactNode } from "react";
import type { QueryResult } from "@/hooks/use-api-query";
import { ErrorState } from "./feedback";

/**
 * Renders the loading skeleton, the error state or the loaded data, so every
 * page handles all three the same way.
 */
export function QueryBoundary<T>({
  query,
  skeleton,
  children,
}: {
  query: QueryResult<T>;
  skeleton: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.error) return <ErrorState error={query.error} onRetry={query.reload} />;
  if (query.loading || query.data === undefined) return <>{skeleton}</>;
  return <>{children(query.data)}</>;
}
