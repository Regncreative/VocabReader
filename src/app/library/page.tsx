import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeletePdfButton } from "@/components/library/delete-pdf-button";
import { UploadPdfButton } from "@/components/library/upload-pdf-button";
import { LibraryIcon, UploadIcon } from "@/components/ui/icons";
import { Card, EmptyState, Page, PageHeader, Skeleton } from "@/components/ui/page";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { getDb } from "@/server/db";
import { listPdfs } from "@/server/queries/overview";

export const metadata: Metadata = { title: "PDF Library" };

export default function LibraryPage() {
  return (
    <Page width="wide">
      <PageHeader
        title="PDF Library"
        icon={<LibraryIcon size={22} />}
        tone="a"
        description="PDF'leri buraya sürükle ya da ekle. Kopyaları bu bilgisayarda, uygulamanın veri klasöründe saklanır."
        actions={<UploadPdfButton />}
      />
      <Suspense
        fallback={
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-[20px]" />
            ))}
          </div>
        }
      >
        <PdfShelf />
      </Suspense>
    </Page>
  );
}

/** Kitap kapağı renkleri: dosya adından sabit seçilir. */
const COVERS = [
  "from-game-a to-game-b",
  "from-game-b to-[#3b2a9e]",
  "from-game-c to-[#1c6f8c]",
  "from-game-d to-game-a",
  "from-[#5b8cff] to-game-b",
];
function coverFor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return COVERS[h % COVERS.length];
}

async function PdfShelf() {
  await connection();
  const db = await getDb();
  const pdfs = await listPdfs(db);
  const now = new Date();

  if (pdfs.length === 0) {
    return (
      <Card className="border-2 border-dashed border-line-strong shadow-none ring-0">
        <EmptyState
          icon={<UploadIcon size={20} />}
          title="İlk PDF'ini ekle"
          description="Bir PDF'i bu sayfaya sürükleyip bırak ya da “PDF ekle” ile seç. Okurken seçtiğin kelimeler hangi PDF'in hangi sayfasında geçtiğiyle birlikte kaydedilir."
          action={<UploadPdfButton variant="secondary" />}
          className="py-16"
        />
      </Card>
    );
  }

  const totalWords = pdfs.reduce((s, p) => s + p._count.occurrences, 0);
  const finished = pdfs.filter((p) => p.lastReadPage >= p.totalPages).length;

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2 text-xs font-bold">
        <span className="rounded-full bg-game-a/12 px-3 py-1.5 text-game-a">{pdfs.length} PDF</span>
        <span className="rounded-full bg-game-b/12 px-3 py-1.5 text-game-b">{totalWords} kelime kaydı</span>
        <span className="rounded-full bg-game-c/14 px-3 py-1.5 text-status-learned">{finished} tamamlandı</span>
      </div>

      <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {pdfs.map((pdf, i) => {
          const name = pdf.filename.replace(/\.pdf$/i, "");
          const progress = Math.round((pdf.lastReadPage / Math.max(1, pdf.totalPages)) * 100);
          const done = progress >= 100;
          return (
            <li key={pdf.id} className="group relative animate-deal" style={{ animationDelay: `${i * 50}ms` }}>
              <Link href={`/reader/${pdf.id}`} className="block" title={pdf.filename}>
                {/* Kapak */}
                <div
                  className={cn(
                    "relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br p-4 text-white",
                    "shadow-[0_14px_30px_-14px_rgb(40_20_120/0.55)] transition-[translate,rotate,box-shadow] duration-300",
                    "group-hover:-translate-y-1.5 group-hover:-rotate-1 group-hover:shadow-[0_22px_40px_-16px_rgb(40_20_120/0.6)]",
                    coverFor(pdf.filename),
                  )}
                >
                  <span aria-hidden="true" className="absolute inset-y-0 left-3 w-px bg-white/25" />
                  <span aria-hidden="true" className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10" />
                  <span className="relative ml-2 self-start rounded-md bg-black/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider">PDF</span>
                  <div className="relative ml-2">
                    <div className="line-clamp-4 font-serif text-[19px] font-semibold leading-tight">{name}</div>
                    <div className="mt-2 text-2xs font-semibold text-white/75">{pdf.totalPages} sayfa</div>
                  </div>
                  {done ? (
                    <span className="absolute right-3 top-3 rounded-full bg-white px-2 py-0.5 text-2xs font-bold text-status-learned">
                      ✓ Bitti
                    </span>
                  ) : null}
                </div>
                {/* Bilgi */}
                <div className="mt-3 px-0.5">
                  <div className="truncate text-[14px] font-bold text-fg group-hover:text-accent">{name}</div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-2xs text-faint">
                    <span className="truncate">
                      {pdf.lastOpenedAt ? `açıldı ${formatRelative(pdf.lastOpenedAt, now)}` : `eklendi ${formatRelative(pdf.createdAt, now)}`}
                    </span>
                    {pdf._count.occurrences > 0 ? (
                      <span className="shrink-0 rounded-full bg-game-b/10 px-1.5 font-bold tabular-nums text-game-b">
                        {pdf._count.occurrences} kelime
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover">
                      <div
                        className={cn("h-full rounded-full", done ? "bg-game-c" : "bg-gradient-to-r from-game-a to-game-b")}
                        style={{ width: `${Math.max(3, progress)}%` }}
                      />
                    </div>
                    <span className="text-2xs font-semibold tabular-nums text-muted">
                      {pdf.lastReadPage}/{pdf.totalPages}
                    </span>
                  </div>
                </div>
              </Link>
              <div className="absolute right-2 top-2 z-10 rounded-[10px] bg-elevated/90 opacity-0 shadow-xs backdrop-blur transition-opacity focus-within:opacity-100 group-hover:opacity-100 [&:has([role=group])]:opacity-100">
                <DeletePdfButton id={pdf.id} filename={pdf.filename} occurrences={pdf._count.occurrences} />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
