"use client";

import { motion } from "framer-motion";
import { ChevronRight, Laptop, Search, Ticket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/feedback";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { visibleNav } from "@/lib/navigation";
import { listAssets } from "@/services/assets.service";
import { listTickets } from "@/services/tickets.service";

/** Debounced copy of a value, so searches fire after the user pauses typing. */
function useDebounced(value: string, delay = 300): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { can } = useAuth();
  const [query, setQuery] = useState("");
  const term = useDebounced(query.trim());
  const searching = term.length >= 2;

  const pages = useMemo(
    () =>
      visibleNav(can).flatMap((group) =>
        group.items.map((item) => ({ ...item, group: group.label })),
      ),
    [can],
  );
  const pageResults = pages.filter((item) => item.label.toLowerCase().includes(query.toLowerCase())).slice(0, 6);

  const tickets = useApiQuery(
    `cmd-tickets:${term}`,
    (signal) => listTickets({ search: term, per_page: 3 }, signal),
    { enabled: searching && can("tickets.view") },
  );
  const assets = useApiQuery(
    `cmd-assets:${term}`,
    (signal) => listAssets({ search: term, per_page: 3 }, signal),
    { enabled: searching && can("assets.view") },
  );

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  const ticketRows = searching ? (tickets.data?.rows ?? []) : [];
  const assetRows = searching ? (assets.data?.rows ?? []) : [];
  const busy = searching && (tickets.fetching || assets.fetching);
  const empty = !pageResults.length && !ticketRows.length && !assetRows.length && !busy;

  return (
    <div className="modal-backdrop command-backdrop" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="command-input">
          <Search size={18} />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pages, tickets, and assets..."
            aria-label="Search pages, tickets, and assets"
          />
          <kbd>ESC</kbd>
        </div>
        <div className="command-results">
          {ticketRows.length > 0 && (
            <>
              <span className="command-label">Tickets</span>
              {ticketRows.map((ticket) => (
                <button key={ticket.id} onClick={() => go(`/tickets/${ticket.id}`)}>
                  <Ticket size={16} />
                  <span>
                    <strong>{ticket.ticket_number}</strong>
                    <small>{ticket.title}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </>
          )}
          {assetRows.length > 0 && (
            <>
              <span className="command-label">Assets</span>
              {assetRows.map((asset) => (
                <button key={asset.id} onClick={() => go(`/assets?search=${encodeURIComponent(asset.asset_code)}`)}>
                  <Laptop size={16} />
                  <span>
                    <strong>{asset.asset_code}</strong>
                    <small>{[asset.brand, asset.model].filter(Boolean).join(" ") || asset.category.name}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </>
          )}
          {pageResults.length > 0 && (
            <>
              <span className="command-label">Pages</span>
              {pageResults.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.href} onClick={() => go(item.href)}>
                    <Icon size={16} />
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.group}</small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                );
              })}
            </>
          )}
          {busy && <span className="command-label">Searching…</span>}
          {empty && <EmptyState icon={Search} title="No matches" description="Try a different page, ticket number, or keyword." />}
        </div>
        <div className="command-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span>
          <span><kbd>↵</kbd> to open</span>
        </div>
      </motion.div>
    </div>
  );
}
