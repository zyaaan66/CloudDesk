"use client";

import { Search } from "lucide-react";
import { useEffect, useState } from "react";

/** Search box that reports changes after a short pause (debounced). */
export function SearchInput({
  value,
  onChange,
  placeholder = "Search anything...",
  delay = 350,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  delay?: number;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (draft === value) return;
    const timer = window.setTimeout(() => onChange(draft), delay);
    return () => window.clearTimeout(timer);
  }, [draft, value, delay, onChange]);

  return (
    <label className="search-input">
      <Search size={17} />
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  );
}
