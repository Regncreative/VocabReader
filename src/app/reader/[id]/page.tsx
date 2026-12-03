import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PdfReader } from "@/components/reader/pdf-reader";
import { getDb } from "@/server/db";
import { getPdfForReading } from "@/server/services/pdf-service";

export async function generateMetadata({ params }: PageProps<"/reader/[id]">): Promise<Metadata> {
  const { id } = await params;
  const db = await getDb();
  const pdf = await getPdfForReading(db, id);
  return { title: pdf?.filename ?? "PDF bulunamadı" };
}

export default function ReaderPage({ params, searchParams }: PageProps<"/reader/[id]">) {
  return (
    <Suspense fallback={<ReaderSkeleton />}>
      <ReaderLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ReaderLoader({
  params,
  searchParams,
}: {
  params: PageProps<"/reader/[id]">["params"];
  searchParams: PageProps<"/reader/[id]">["searchParams"];
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  await connection();
  const db = await getDb();
  const pdf = await getPdfForReading(db, id);
  if (!pdf) notFound();

  // ?page=N (ör. kelime detayındaki sayfa bağlantıları) kalınan sayfanın önüne geçer
  const requested = Number.parseInt(typeof query.page === "string" ? query.page : "", 10);
  const requestedPage = Number.isInteger(requested) && requested >= 1 && requested <= pdf.totalPages ? requested : null;
  const initialPage = requestedPage ?? pdf.lastReadPage;

  return (
    <PdfReader
      // Yalnızca farklı PDF ya da açıkça istenen sayfa okuyucuyu sıfırlar. lastReadPage key'e
      // girmez: kelime kaydı sonrası sayfa yenilenince okuyucu baştan yüklenmesin.
      key={`${pdf.id}:${requestedPage ?? ""}`}
      pdfId={pdf.id}
      filename={pdf.filename}
      fileSize={pdf.fileSize}
      initialPage={initialPage}
    />
  );
}

function ReaderSkeleton() {
  return (
    <div className="flex h-full flex-col" role="status" aria-label="PDF yükleniyor">
      <div className="h-11 shrink-0 shadow-[0_1px_0_var(--line)]" />
      <div className="flex-1 overflow-hidden bg-reader px-6 pt-6">
        <div className="mx-auto aspect-[8.5/11] w-full max-w-[720px] animate-pulse rounded-[2px] bg-canvas/70 shadow-page" />
      </div>
    </div>
  );
}
