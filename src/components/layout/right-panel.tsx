"use client";

import type { ReactNode } from "react";
import { PanelRightIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/stores/ui-store";

/**
 * Kapatılabilir sağ panel. İçeriği rotaya göre app/@panel/* sağlar (başlık dahil).
 * Geniş ekranda yerleşik sütun, dar ekranda içeriğin üzerine açılan katmandır.
 * Odak modunda (çalışma oturumu) gizlenir.
 */
export function RightPanel({ children }: { children: ReactNode }) {
  const open = useUiStore((s) => s.rightPanelOpen);
  const focusMode = useUiStore((s) => s.focusMode);
  const setOpen = useUiStore((s) => s.setRightPanelOpen);
  if (!open || focusMode) return null;

  return (
    <>
      {/* Dar ekranda panel içeriğin üzerine açılır; arka plana tıklamak paneli kapatır */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className="fixed inset-0 z-20 bg-black/25 animate-fade-in lg:hidden"
      />
      <aside
        id="right-panel"
        aria-label="Sağ panel"
        className="fixed inset-y-0 right-0 z-30 flex w-[min(360px,90vw)] shrink-0 flex-col bg-elevated shadow-popover animate-fade-in lg:static lg:z-auto lg:my-3 lg:mr-3 lg:rounded-[24px] lg:shadow-card lg:ring-1 lg:ring-line lg:animate-none"
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 lg:rounded-[24px]">{children}</div>
      </aside>
    </>
  );
}

/** Panel içeriklerinin ortak başlığı: başlık + aksiyonlar + paneli gizle. */
export function PanelHeader({ title, actions }: { title: ReactNode; actions?: ReactNode }) {
  const setOpen = useUiStore((s) => s.setRightPanelOpen);
  return (
    <div className="sticky top-0 z-10 -mx-5 mb-3 flex h-14 items-center justify-between gap-2 border-b border-line bg-elevated/90 px-5 backdrop-blur">
      <div className="flex min-w-0 items-center gap-2 truncate text-[14px] font-bold text-fg">
        <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
        {title}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {actions}
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Sağ paneli gizle" title="Paneli gizle (Ctrl .)">
          <PanelRightIcon size={15} />
        </Button>
      </div>
    </div>
  );
}
