import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/server/db";
import { getStudyCountToday } from "@/server/queries/learning";
import { getLastOpenedPdf } from "@/server/queries/overview";
import { getPlayerStats } from "@/server/services/practice-service";
import { SidebarNav, SidebarNavView, type SidebarData } from "./sidebar-nav";
import { SidebarShell } from "./sidebar-shell";

/**
 * Sol sidebar (koyu çivit): marka, oyuncu kartı (seviye/seri/XP), "PDF aç", renkli gruplanmış
 * gezinme (sayılarla), "okumaya devam et" kartı ve alt kısımda ayarlar + panel düğmesi. Sayılar veritabanından gelir; yüklenirken menü sayısız gösterilir.
 */
export function Sidebar() {
  return (
    <SidebarShell>
      <Link
        href="/"
        className="flex h-16 shrink-0 items-center justify-center gap-3 px-4 md:justify-start"
        aria-label="Vocab Reader — Dashboard"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- küçük, yerel SVG logo */}
        <img src="/logo.svg" alt="" width={38} height={38} className="h-[38px] w-[38px] shrink-0 rotate-[-6deg] drop-shadow-[0_3px_0_rgb(0_0_0/0.3)]" />
        <span className="hidden leading-tight md:block">
          <span className="block text-[15px] font-extrabold tracking-tight text-side-fg">Vocab Reader</span>
          <span className="block text-2xs font-medium text-side-faint">oku · kaydet · oyna</span>
        </span>
      </Link>
      {/* Dinamik rotalarda usePathname askıya alınabilir; bu sırada menü aktif durum olmadan çizilir */}
      <Suspense fallback={<SidebarNavView data={null} active={null} />}>
        <SidebarWithData />
      </Suspense>
    </SidebarShell>
  );
}

async function SidebarWithData() {
  await connection();
  const db = await getDb();
  const [counts, study, lastPdf, player] = await Promise.all([
    Promise.all([db.pDFDocument.count(), db.vocabulary.count()]),
    getStudyCountToday(db),
    getLastOpenedPdf(db),
    getPlayerStats(db),
  ]);
  const data: SidebarData = {
    pdfs: counts[0],
    words: counts[1],
    study,
    lastPdf: lastPdf
      ? { id: lastPdf.id, filename: lastPdf.filename, page: lastPdf.lastReadPage, total: lastPdf.totalPages }
      : null,
    player: {
      level: player.level,
      title: player.title,
      progress: player.progress,
      streak: player.streak,
      activeToday: player.activeToday,
      xpToday: player.xpToday,
    },
  };
  return <SidebarNav data={data} />;
}
