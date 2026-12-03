"use client";

import { useEffect, useRef } from "react";

const SAVE_DELAY_MS = 1000;

/**
 * Okunan sayfayı otomatik kaydeder.
 *  - Okuyucu hazır olunca hemen (lastOpenedAt güncellensin diye)
 *  - Sayfa değiştikçe 1 sn gecikmeyle (hızlı kaydırmada istek yağmuru olmasın)
 *  - Sekme kapanırken / sayfadan çıkarken bekleyen değer sendBeacon ile (veri kaybı olmasın)
 */
export function useReadingPosition(pdfId: string, currentPage: number, ready: boolean) {
  const url = `/api/pdfs/${pdfId}/position`;
  const savedRef = useRef<number | null>(null);
  const pendingRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!ready) return;

    const send = (page: number, viaBeacon = false) => {
      pendingRef.current = null;
      if (savedRef.current === page) return;
      savedRef.current = page;
      const body = JSON.stringify({ page });
      if (viaBeacon && navigator.sendBeacon?.(url, new Blob([body], { type: "application/json" }))) return;
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {
        savedRef.current = null; // bir sonraki değişiklikte tekrar denensin
      });
    };

    if (savedRef.current === null) {
      send(currentPage);
      return;
    }

    pendingRef.current = currentPage;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => send(currentPage), SAVE_DELAY_MS);
  }, [url, currentPage, ready]);

  // Çıkışta bekleyen kaydı gönder
  useEffect(() => {
    const flush = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const page = pendingRef.current;
      if (page === null || savedRef.current === page) return;
      pendingRef.current = null;
      savedRef.current = page;
      navigator.sendBeacon?.(url, new Blob([JSON.stringify({ page })], { type: "application/json" }));
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush(); // okuyucudan başka bir sayfaya geçiş
    };
  }, [url]);
}
