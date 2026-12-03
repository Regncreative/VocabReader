"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/ui/button";
import { SearchIcon } from "@/components/ui/icons";
import { readVocabularyParams, vocabularyHref } from "@/lib/vocabulary-url";

/**
 * Arama kutusu: yazdıkça (200 ms gecikmeyle) URL'deki q parametresini günceller.
 * "/" tuşu kutuya odaklanır, Esc temizler.
 */
export function VocabularySearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const [value, setValue] = useState(urlQuery);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPushed = useRef(urlQuery);

  // Geri/ileri ile URL değişirse kutuyu eşitle
  useEffect(() => {
    if (urlQuery !== lastPushed.current) {
      lastPushed.current = urlQuery;
      setValue(urlQuery);
    }
  }, [urlQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const update = (next: string) => {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const current = readVocabularyParams(Object.fromEntries(searchParams.entries()));
      lastPushed.current = next.trim();
      router.replace(vocabularyHref(current, { q: next.trim() || null, limit: null }), { scroll: false });
    }, 200);
  };

  return (
    <div className="relative w-full sm:w-80">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-accent">
        <SearchIcon size={16} />
      </span>
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => update(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            if (value) update("");
            else e.currentTarget.blur();
          }
        }}
        placeholder="Kelime veya anlam ara"
        aria-label="Kelime ara"
        className="h-11 w-full rounded-2xl bg-elevated pl-10 pr-10 text-sm text-fg shadow-card outline-none ring-1 ring-line transition-[box-shadow] placeholder:text-faint focus:ring-2 focus:ring-accent [&::-webkit-search-cancel-button]:hidden"
      />
      {!focused && !value ? (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-faint">
          <Kbd>/</Kbd>
        </span>
      ) : null}
    </div>
  );
}
