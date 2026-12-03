"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FitWidthIcon,
  MinusIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/cn";

type Props = {
  filename: string;
  currentPage: number;
  totalPages: number;
  onGoToPage: (page: number) => void;
  zoomPercent: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  fitWidth: boolean;
  onToggleFitWidth: () => void;
};

/**
 * İnce okuyucu araç çubuğu. Altındaki 2px çizgi belgedeki konumu gösterir; böylece
 * ayrı bir ilerleme göstergesine gerek kalmaz.
 */
export function ReaderToolbar(props: Props) {
  const { filename, currentPage, totalPages } = props;
  const progress = totalPages > 1 ? (currentPage - 1) / (totalPages - 1) : 1;

  return (
    <div className="relative z-10 flex h-11 shrink-0 items-center gap-2 bg-canvas px-2 shadow-[0_1px_0_var(--line)]">
      <Link
        href="/library"
        title="PDF Library'ye dön"
        aria-label="PDF Library'ye dön"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-fg"
      >
        <ArrowLeftIcon size={15} />
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg" title={filename}>
        {filename}
      </h1>

      <div className="flex shrink-0 items-center rounded-md bg-subtle p-0.5" role="group" aria-label="Sayfa gezinme">
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-6 w-6"
          onClick={() => props.onGoToPage(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Önceki sayfa"
          title="Önceki sayfa (←)"
        >
          <ChevronLeftIcon size={14} />
        </Button>
        {/* key: sayfa dışarıdan değişince (kaydırma) giriş kutusu yeni değerle başlar */}
        <PageInput key={currentPage} currentPage={currentPage} totalPages={totalPages} onGoToPage={props.onGoToPage} />
        <span className="pr-1 text-xs tabular-nums text-faint">/ {totalPages}</span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-6 w-6"
          onClick={() => props.onGoToPage(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Sonraki sayfa"
          title="Sonraki sayfa (→)"
        >
          <ChevronRightIcon size={14} />
        </Button>
      </div>

      <div className="flex shrink-0 items-center rounded-md bg-subtle p-0.5" role="group" aria-label="Yakınlaştırma">
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-6 w-6"
          onClick={props.onZoomOut}
          disabled={!props.canZoomOut}
          aria-label="Uzaklaştır"
          title="Uzaklaştır (Ctrl −)"
        >
          <MinusIcon size={14} />
        </Button>
        <span className="w-10 text-center text-xs tabular-nums text-muted" aria-live="polite">
          {props.zoomPercent}%
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-6 w-6"
          onClick={props.onZoomIn}
          disabled={!props.canZoomIn}
          aria-label="Yakınlaştır"
          title="Yakınlaştır (Ctrl +)"
        >
          <PlusIcon size={14} />
        </Button>
        <span className="mx-0.5 h-3.5 w-px bg-line-strong" aria-hidden="true" />
        <button
          type="button"
          onClick={props.onToggleFitWidth}
          aria-pressed={props.fitWidth}
          aria-label="Genişliğe sığdır"
          title="Genişliğe sığdır (Ctrl 0)"
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-[5px] transition-colors",
            props.fitWidth ? "bg-elevated text-fg shadow-xs" : "text-muted hover:bg-hover hover:text-fg",
          )}
        >
          <FitWidthIcon size={14} />
        </button>
      </div>

      {/* Belgedeki konum */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5" aria-hidden="true">
        <div className="h-full bg-accent/70 transition-[width] duration-300 ease-out" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}

function PageInput({
  currentPage,
  totalPages,
  onGoToPage,
}: {
  currentPage: number;
  totalPages: number;
  onGoToPage: (page: number) => void;
}) {
  const [value, setValue] = useState(String(currentPage));

  const commit = () => {
    const n = Number.parseInt(value, 10);
    if (Number.isFinite(n) && n >= 1 && n <= totalPages) onGoToPage(n);
    else setValue(String(currentPage));
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label="Sayfa numarası"
      value={value}
      onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          setValue(String(currentPage));
          e.currentTarget.blur();
        }
      }}
      className="h-6 w-9 rounded-[5px] bg-transparent text-center text-xs font-medium tabular-nums text-fg outline-none transition-colors hover:bg-hover focus:bg-elevated focus:shadow-xs"
    />
  );
}
