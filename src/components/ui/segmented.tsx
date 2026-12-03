import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Segmentli kontrol (filtre sekmeleri, mod seçimi). Bağlantı (Link) veya buton olarak
 * kullanılabilir; seçili öğe yükseltilmiş yüzeyle gösterilir.
 */
export function Segmented({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <div role="tablist" aria-label={label} className={cn("inline-flex items-center gap-0.5 rounded-xl bg-subtle p-1 ring-1 ring-line ring-inset", className)}>
      {children}
    </div>
  );
}

const itemClass = (active: boolean, disabled?: boolean) =>
  cn(
    "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition-colors duration-100",
    active ? "bg-elevated text-fg shadow-xs ring-1 ring-line ring-inset" : "text-muted hover:text-fg",
    disabled && "pointer-events-none opacity-45",
  );

export function SegmentedLink({
  href,
  active,
  children,
  count,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
  count?: number;
}) {
  return (
    <Link href={href} scroll={false} role="tab" aria-selected={active} className={itemClass(active)}>
      {children}
      {count !== undefined ? <span className={cn("tabular-nums", active ? "text-muted" : "text-faint")}>{count}</span> : null}
    </Link>
  );
}

export function SegmentedButton({
  active,
  onClick,
  children,
  disabled,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      aria-disabled={disabled}
      title={title}
      onClick={disabled ? undefined : onClick}
      className={itemClass(active, disabled)}
    >
      {children}
    </button>
  );
}
