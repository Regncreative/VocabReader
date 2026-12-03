import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Sayfa düzeni bileşenleri. Tüm çalışma ekranları aynı ritmi kullanır:
 *  - içerik genişliği: varsayılan 960px (geniş: 1120px, dar: 640px)
 *  - yatay boşluk 24/40px, üst boşluk 32px, başlık altı 28px, bölümler arası 40px
 */

const widths = { narrow: "max-w-2xl", default: "max-w-[960px]", wide: "max-w-[1120px]" } as const;

export function Page({
  children,
  className,
  width = "default",
}: {
  children: ReactNode;
  className?: string;
  width?: keyof typeof widths;
}) {
  return <div className={cn("mx-auto w-full px-6 pb-16 pt-8 md:px-10", widths[width], className)}>{children}</div>;
}

export type Tone = "a" | "b" | "c" | "d" | "neutral";

export const TONE_BG: Record<Tone, string> = {
  a: "bg-game-a",
  b: "bg-game-b",
  c: "bg-game-c",
  d: "bg-game-d",
  neutral: "bg-fg/80",
};
export const TONE_SOFT: Record<Tone, string> = {
  a: "bg-game-a/12 text-game-a",
  b: "bg-game-b/12 text-game-b",
  c: "bg-game-c/14 text-game-c",
  d: "bg-game-d/16 text-game-d",
  neutral: "bg-subtle text-muted",
};

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  icon,
  tone = "b",
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  /** Başlığın solunda renkli ikon karesi */
  icon?: ReactNode;
  tone?: Tone;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 items-center gap-4">
        {icon ? (
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 rotate-[-4deg] items-center justify-center rounded-2xl text-white shadow-[0_4px_0_0_rgb(0_0_0/0.14)]",
              TONE_BG[tone],
            )}
          >
            {icon}
          </div>
        ) : null}
        <div className="min-w-0">
          {eyebrow ? <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-faint">{eyebrow}</div> : null}
          <h1 className="text-title font-extrabold text-fg">{title}</h1>
          {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Kart yüzeyi: yuvarlak, hafif gölgeli. */
export function Card({
  children,
  className,
  as: Tag = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn("rounded-[20px] bg-elevated p-5 shadow-card ring-1 ring-line sm:p-6", className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Renkli ikonlu sayı kartı. */
export function StatTile({
  icon,
  label,
  value,
  hint,
  tone = "b",
  className,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3.5 rounded-[18px] bg-elevated p-4 shadow-card ring-1 ring-line", className)}>
      <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", TONE_SOFT[tone])}>{icon}</div>
      <div className="min-w-0">
        <div className="text-[22px] font-extrabold leading-7 tabular-nums tracking-tight text-fg">{value}</div>
        <div className="truncate text-xs font-medium text-muted">{label}</div>
        {hint ? <div className="truncate text-2xs text-faint">{hint}</div> : null}
      </div>
    </div>
  );
}

/** Bölüm: küçük, sakin bir başlık + isteğe bağlı sağ aksiyon. Kutu yok. */
export function Section({
  title,
  action,
  children,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <div className="mb-3.5 flex items-baseline justify-between gap-4">
        <h2 className="text-[15px] font-bold tracking-tight text-fg">{title}</h2>
        {action ? <div className="text-sm">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Boş durum. Sayfa düzeyinde ortalanmış (varsayılan) ya da bir bölüm içinde sola hizalı
 * (`inline`). Kutu içine alınmaz; ikon küçük, ton farklı bir kare içinde durur.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  inline = false,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  inline?: boolean;
  className?: string;
}) {
  if (inline) {
    return (
      <div className={cn("py-3", className)}>
        <p className="text-sm font-medium text-fg">{title}</p>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    );
  }
  return (
    <div className={cn("flex flex-col items-center px-6 py-20 text-center animate-fade-in", className)}>
      {icon ? (
        <div className="mb-4 flex h-12 w-12 rotate-[-4deg] items-center justify-center rounded-2xl bg-accent-soft text-accent">
          {icon}
        </div>
      ) : null}
      <p className="text-[15px] font-semibold text-fg">{title}</p>
      {description ? <p className="mt-1.5 max-w-sm text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-5 flex items-center gap-2">{action}</div> : null}
    </div>
  );
}

/** Tipografik metrik: büyük sayı + etiket. Kutu yok; satır içinde yan yana dizilir. */
export function Metric({
  label,
  value,
  hint,
  tone,
  size = "md",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "accent" | "due" | "learned";
  size?: "md" | "lg";
}) {
  return (
    <div className="min-w-0">
      <div
        className={cn(
          "font-semibold tabular-nums tracking-tight",
          size === "lg" ? "text-display" : "text-[26px] leading-8",
          tone === "accent" ? "text-accent" : tone === "due" ? "text-status-due" : tone === "learned" ? "text-status-learned" : "text-fg",
        )}
      >
        {value}
      </div>
      <div className="mt-0.5 text-sm text-muted">{label}</div>
      {hint ? <div className="text-xs text-faint">{hint}</div> : null}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  className,
  tone = "accent",
  label,
}: {
  value: number;
  max: number;
  className?: string;
  tone?: "accent" | "learned";
  label?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className={cn("h-2 overflow-hidden rounded-full bg-hover", className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500 ease-out",
          tone === "learned" ? "bg-gradient-to-r from-game-c to-status-learned" : "bg-gradient-to-r from-accent to-game-a/80",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Yükleme sırasında içerik iskeleti (Suspense fallback). */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-subtle", className)} />;
}

/** Liste/tablo satırları için iskelet. */
export function RowsSkeleton({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10" />
      ))}
    </div>
  );
}
