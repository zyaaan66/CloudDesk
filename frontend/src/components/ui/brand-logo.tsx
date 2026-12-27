"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";

/**
 * Renders the custom brand logo from `/logo/logo.png` inside `frontend/public/logo/`.
 * Falls back to the default Sparkles icon when no custom logo file is present.
 */
export function BrandLogo({ size = 18 }: { size?: number }) {
  const [missing, setMissing] = useState(false);

  if (missing) {
    return <Sparkles size={size} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo/logo.png"
      alt="CloudDesk Logo"
      onError={() => setMissing(true)}
    />
  );
}
