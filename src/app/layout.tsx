import type { Metadata } from "next";
import { RightPanel } from "@/components/layout/right-panel";
import { Sidebar } from "@/components/layout/sidebar";
import { UiStoreHydrator } from "@/components/layout/ui-store-hydrator";
import { PdfDropzone } from "@/components/library/library-dropzone";
import { UploadToast } from "@/components/library/upload-pdf-button";
// Yerelde paketli fontlar (çevrimdışı çalışır): arayüz Inter, okuma/kelime Newsreader
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Vocab Reader", template: "%s · Vocab Reader" },
  description: "PDF okurken İngilizce kelime biriktirme ve öğrenme uygulaması",
};

export default function RootLayout({ children, panel }: LayoutProps<"/">) {
  return (
    <html lang="tr" className="h-full antialiased">
      <body className="h-full overflow-hidden">
        <UiStoreHydrator />
        {/* Bilgisayardaki bir PDF uygulamanın herhangi bir yerine bırakılınca okuyucuda açılır */}
        <PdfDropzone>
          <div className="flex h-full">
            <Sidebar />
            <main className="min-w-0 flex-1 overflow-y-auto bg-canvas">{children}</main>
            {/* Sağ panelin içeriği rotaya göre değişir: app/@panel/* (paralel route) */}
            <RightPanel>{panel}</RightPanel>
          </div>
        </PdfDropzone>
        <UploadToast />
      </body>
    </html>
  );
}
