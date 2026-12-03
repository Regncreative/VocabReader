"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { UploadIcon } from "@/components/ui/icons";
import { usePdfUpload } from "./use-pdf-upload";

/**
 * Uygulamanın tamamı PDF bırakma alanıdır. Dosya sürüklenince sakin bir katman belirir;
 * bırakılan tek PDF yüklenip okuyucuda açılır (zaten kütüphanedeyse doğrudan açılır).
 */
export function PdfDropzone({ children }: { children: ReactNode }) {
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const { upload } = usePdfUpload();

  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current += 1;
      setDragging(true);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      void upload(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [upload]);

  return (
    <div className="relative h-full">
      {children}
      {dragging ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-canvas/80 backdrop-blur-[2px] animate-fade-in">
          <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-accent/50 bg-elevated px-14 py-10 shadow-popover">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <UploadIcon size={18} />
            </span>
            <p className="mt-3 text-[15px] font-semibold text-fg">PDF&apos;i bırak</p>
            <p className="mt-0.5 text-[13px] text-muted">Okuyucuda açılacak ve kütüphanene eklenecek</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
