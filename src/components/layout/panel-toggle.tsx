"use client";

import { useEffect } from "react";
import { PanelRightIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

/** Sağ paneli aç/kapat. Kısayol: Ctrl/⌘ + . */
export function PanelToggle() {
  const open = useUiStore((s) => s.rightPanelOpen);
  const toggle = useUiStore((s) => s.toggleRightPanel);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ".") {
        e.preventDefault();
        useUiStore.getState().toggleRightPanel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={open}
      aria-controls="right-panel"
      title={`${open ? "Sağ paneli gizle" : "Sağ paneli göster"} (Ctrl .)`}
      className={cn(
        "group flex h-10 w-full items-center justify-center gap-3 rounded-xl px-2 text-[13px] font-semibold transition-colors duration-100 md:justify-start",
        "text-side-muted hover:bg-side-hover hover:text-side-fg",
      )}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-side-muted">
        <PanelRightIcon size={15} />
      </span>
      <span className="hidden flex-1 text-left md:inline">{open ? "Paneli gizle" : "Paneli göster"}</span>
      <span className="hidden text-2xs text-side-faint md:inline">Ctrl .</span>
    </button>
  );
}
