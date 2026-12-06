"use client";

import { useState } from "react";

export default function MobileMenuToggle({
  targetId,
  label = "Menu",
  className = "mobile-menu-toggle",
}: {
  targetId: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <button
      type="button"
      className={className}
      aria-expanded={open}
      aria-controls={targetId}
      onClick={() => {
        const el = document.getElementById(targetId);
        if (!el) return;
        const next = !open;
        setOpen(next);
        el.dataset.open = next ? "true" : "false";
      }}
    >
      <span className="mobile-menu-toggle-icon" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="mobile-menu-toggle-label">{open ? "Close" : label}</span>
    </button>
  );
}
