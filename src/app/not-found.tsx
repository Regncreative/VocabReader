import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Page } from "@/components/ui/page";

export default function NotFound() {
  return (
    <Page>
      <EmptyState
        icon={<span className="text-sm font-semibold tabular-nums">404</span>}
        title="Sayfa bulunamadı"
        description="Aradığın sayfa mevcut değil ya da kaydı silinmiş olabilir."
        action={<ButtonLink href="/">Dashboard&apos;a dön</ButtonLink>}
      />
    </Page>
  );
}
