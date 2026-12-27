"use client";

import { useApiQuery } from "@/hooks/use-api-query";
import {
  listAssetCategories,
  listTicketCategories,
  listTicketPriorities,
} from "@/services/lookups.service";

export function useTicketCategories() {
  return useApiQuery("lookup-ticket-categories", (s) => listTicketCategories(s));
}
export function useTicketPriorities() {
  return useApiQuery("lookup-ticket-priorities", (s) => listTicketPriorities(s));
}
export function useAssetCategories() {
  return useApiQuery("lookup-asset-categories", (s) => listAssetCategories(s));
}
