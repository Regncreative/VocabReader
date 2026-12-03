"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

/** Sidebar kabı: odak modunda (çalışma oturumu) gizlenir. */
export function SidebarShell({ children }: { children: ReactNode }) {
  const focusMode = useUiStore((s) => s.focusMode);
  return (
    <aside
      className={cn(
        "relative flex h-full w-16 shrink-0 flex-col overflow-hidden border-r border-white/5 bg-sidebar text-side-fg md:w-64",
        focusMode && "hidden",
      )}
    >
      {/* yumuşak renk lekeleri */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-game-b/25 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-20 h-56 w-56 rounded-full bg-game-a/15 blur-3xl" />
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </aside>
  );
}
