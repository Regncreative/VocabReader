"use client";

import Link from "next/link";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { CloseIcon, UploadIcon } from "@/components/ui/icons";
import { usePdfUpload } from "./use-pdf-upload";

function HiddenPdfInput({ inputRef, onFiles }: { inputRef: React.RefObject<HTMLInputElement | null>; onFiles: (f: File[]) => void }) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept="application/pdf,.pdf"
      multiple
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        onFiles(files);
      }}
      data-testid="pdf-file-input"
    />
  );
}

/** "PDF ekle" düğmesi (gizli dosya seçici ile). */
export function UploadPdfButton({ variant = "primary" }: { variant?: "primary" | "secondary" }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { upload, busy } = usePdfUpload();

  return (
    <>
      <HiddenPdfInput inputRef={inputRef} onFiles={(f) => void upload(f)} />
      <Button variant={variant} onClick={() => inputRef.current?.click()} disabled={busy !== null}>
        <UploadIcon size={14} />
        {busy ?? "PDF ekle"}
      </Button>
    </>
  );
}

/** Sidebar'daki "PDF aç": bilgisayardaki (ör. indirilmiş) PDF'i seçip doğrudan okuyucuda açar. */
export function OpenPdfNavButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const { upload, busy } = usePdfUpload();

  return (
    <>
      <HiddenPdfInput inputRef={inputRef} onFiles={(f) => void upload(f)} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy !== null}
        title="Bilgisayarındaki bir PDF'i aç (sayfaya sürükleyip bırakabilirsin de)"
        className="group flex h-10 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-game-b to-game-a px-3 text-[13px] font-bold text-white shadow-[0_3px_0_0_rgb(0_0_0/0.25)] transition-[filter,translate] duration-150 hover:brightness-110 active:translate-y-px disabled:opacity-60 md:justify-start"
      >
        <span className="shrink-0">
          <UploadIcon size={16} />
        </span>
        <span className="hidden flex-1 truncate text-left md:inline">{busy ?? "PDF aç"}</span>
        <span className="hidden rounded-md bg-white/20 px-1.5 text-2xs font-semibold md:inline">sürükle</span>
      </button>
    </>
  );
}

/** Yükleme hataları — sayfanın altında beliren bildirim (her sayfada çalışır). */
export function UploadToast() {
  const { errors, clearErrors, busy } = usePdfUpload();
  if (errors.length === 0 && !busy) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
      <div
        role={errors.length > 0 ? "alert" : "status"}
        className="pointer-events-auto flex max-w-lg items-start gap-3 rounded-lg bg-elevated px-4 py-3 text-[13px] shadow-popover animate-pop-in"
      >
        {busy ? (
          <span className="text-muted">{busy}</span>
        ) : (
          <>
            <ul className="min-w-0 flex-1 space-y-1">
              {errors.map((e) => (
                <li key={e.filename} className="text-fg">
                  <span className="font-medium">{e.filename}</span>
                  <span className="text-muted"> — {e.message}</span>{" "}
                  {e.existingId ? (
                    <Link href={`/reader/${e.existingId}`} onClick={clearErrors} className="font-medium text-accent hover:underline">
                      Aç
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
            <button type="button" onClick={clearErrors} aria-label="Bildirimi kapat" className="text-faint hover:text-fg">
              <CloseIcon size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
