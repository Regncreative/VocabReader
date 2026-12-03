import { ButtonLink } from "@/components/ui/button";
import { LearningIcon } from "@/components/ui/icons";
import { EmptyState, Page } from "@/components/ui/page";

/** Oyun için yeterli anlamlı kelime yoksa gösterilir. */
export function NotEnoughWords({ need, have, missing }: { need: number; have: number; missing: number }) {
  return (
    <Page width="narrow">
      <EmptyState
        icon={<LearningIcon size={18} />}
        title={`Bu oyun için en az ${need} anlamlı kelime gerekli`}
        description={
          missing > 0
            ? `Şu an ${have} kelimenin Türkçe anlamı var; ${missing} kelimenin anlamı boş. Learning sayfasındaki “Otomatik doldur” ile anlamları çevirebilirsin.`
            : `Şu an ${have} kelimen var. PDF okurken kelime kaydettikçe oyun açılacak.`
        }
        action={
          <ButtonLink href="/learning" variant="primary">
            Learning&apos;e dön
          </ButtonLink>
        }
      />
    </Page>
  );
}
