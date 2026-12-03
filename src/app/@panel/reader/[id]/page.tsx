import { PanelHeader } from "@/components/layout/right-panel";
import { RecentWordsSection } from "@/components/panel/default-panel";
import { ReaderSelectionPanel } from "@/components/reader/reader-selection-panel";

/** Okuyucudayken sağ panel: seçili kelime + son kaydedilenler. */
export default function ReaderPanel() {
  return (
    <>
      <PanelHeader title="Kelimeler" />
      <ReaderSelectionPanel />
      <RecentWordsSection />
    </>
  );
}
