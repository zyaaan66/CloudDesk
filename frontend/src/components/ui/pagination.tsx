import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "@/types/api";

export function Pagination({
  meta,
  noun = "items",
  onPage,
}: {
  meta: PaginationMeta;
  noun?: string;
  onPage: (page: number) => void;
}) {
  const from = meta.total === 0 ? 0 : (meta.current_page - 1) * meta.per_page + 1;
  const to = Math.min(meta.current_page * meta.per_page, meta.total);
  return (
    <div className="pagination">
      <span>
        Showing {from}–{to} of {meta.total} {noun}
      </span>
      <div>
        <button
          type="button"
          aria-label="Previous page"
          disabled={meta.current_page <= 1}
          onClick={() => onPage(meta.current_page - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <span className="page-number active">{meta.current_page}</span>
        <button
          type="button"
          aria-label="Next page"
          disabled={meta.current_page >= meta.last_page}
          onClick={() => onPage(meta.current_page + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
