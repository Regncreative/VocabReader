"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, Page } from "@/components/ui/page";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Page>
      <EmptyState
        title="Bir şeyler ters gitti"
        description="Bu ekran yüklenirken bir hata oluştu. Verilerin etkilenmedi; tekrar denemek için yenile."
        action={
          <Button variant="secondary" onClick={reset}>
            Tekrar dene
          </Button>
        }
      />
    </Page>
  );
}
