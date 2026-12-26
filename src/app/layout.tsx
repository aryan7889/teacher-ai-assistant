import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/figtree";
import "./globals.css";
import { ClassEntryProvider } from "@/components/classroom/class-entry";
import { MotionProvider } from "@/components/ui/motion-provider";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: { default: site.title, template: `%s | ${site.name}` },
  description: site.description,
  openGraph: { title: site.title, description: site.description, type: "website" },
};

export const viewport: Viewport = { themeColor: "#0f1a2b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <noscript>
          {/* Scroll reveals start hidden; show everything when scripts are off. */}
          <style>{`[data-reveal]{opacity:1!important;transform:none!important}`}</style>
        </noscript>
      </head>
      <body>
        <MotionProvider>
          <ClassEntryProvider>{children}</ClassEntryProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
