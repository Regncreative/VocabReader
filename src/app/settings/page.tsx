import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DesktopDataButton } from "@/components/settings/desktop-data-button";
import { WordListControls } from "@/components/settings/wordlist-controls";
import { SettingsIcon } from "@/components/ui/icons";
import { Page, PageHeader, RowsSkeleton } from "@/components/ui/page";
import { NEW_WORDS_PER_DAY, SESSION_MAX_CARDS, LEARNED_INTERVAL_DAYS } from "@/lib/learning";
import { getDb } from "@/server/db";
import { getDatabaseFile, getDataDir, getPdfDir } from "@/server/paths";
import { getLibrarySummary } from "@/server/queries/dashboard";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Page width="narrow">
      <PageHeader title="Settings" icon={<SettingsIcon size={22} />} tone="b" description="Verilerin nerede durduğu ve öğrenme kuralları." />
      <Suspense fallback={<RowsSkeleton rows={6} />}>
        <SettingsContent />
      </Suspense>
    </Page>
  );
}

function Group({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-5 rounded-[20px] bg-elevated p-5 shadow-card ring-1 ring-line sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[15px] font-bold text-fg">{title}</h2>
        {action}
      </div>
      {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
      <dl className="mt-3 divide-y divide-line">{children}</dl>
    </section>
  );
}

function Row({ label, children, mono = false }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[180px_1fr] sm:gap-6">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={mono ? "break-all font-mono text-xs leading-5 text-fg" : "text-[13px] text-fg"}>{children}</dd>
    </div>
  );
}

async function SettingsContent() {
  await connection();
  const db = await getDb();
  const [s, oxfordCount] = await Promise.all([getLibrarySummary(db), db.vocabulary.count({ where: { origin: "oxford3000" } })]);

  return (
    <div>
      <section className="mb-5 rounded-[20px] bg-elevated p-5 shadow-card ring-1 ring-line sm:p-6">
        <h2 className="text-[15px] font-bold text-fg">Kelime listesi</h2>
        <p className="mt-0.5 text-[13px] text-muted">Hazır listeyi yükle ya da sözlüğü sıfırla.</p>
        <div className="mt-4">
          <WordListControls total={s.total} oxfordCount={oxfordCount} />
        </div>
      </section>

      <Group
        title="Yerel depolama"
        action={<DesktopDataButton />}
        description="Tüm veriler bu bilgisayarda saklanır; internet bağlantısı gerekmez. Yedek almak için uygulama kapalıyken veri klasörünü kopyalaman yeterli."
      >
        <Row label="Veri klasörü" mono>
          {getDataDir()}
        </Row>
        <Row label="Veritabanı" mono>
          {getDatabaseFile()}
        </Row>
        <Row label="PDF dosyaları" mono>
          {getPdfDir()}
        </Row>
      </Group>

      <Group title="Kayıtlar">
        <Row label="PDF">{s.pdfs}</Row>
        <Row label="Kelime">
          {s.total} <span className="text-muted">({s.NEW} yeni · {s.LEARNING} öğreniliyor · {s.LEARNED} öğrenildi)</span>
        </Row>
        <Row label="Kelime karşılaşması">{s.occurrences}</Row>
      </Group>

      <Group title="Öğrenme kuralları" description="Aralıklı tekrar SM-2 algoritmasıyla planlanır.">
        <Row label="Günlük yeni kelime">En fazla {NEW_WORDS_PER_DAY}</Row>
        <Row label="Oturum boyutu">En fazla {SESSION_MAX_CARDS} kart</Row>
        <Row label="Öğrenildi sayılma">Tekrar aralığı {LEARNED_INTERVAL_DAYS} güne ulaşınca</Row>
      </Group>
    </div>
  );
}
