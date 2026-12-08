import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import type { ReactNode } from "react";

import "./globals.css";
import ThemeProvider from "./components/ThemeProvider";
import NavigationLoadingBar from "./components/NavigationLoadingBar";
import PageLoadingProvider from "./components/PageLoadingProvider";

const geologica = localFont({
  src: [
    { path: "../../../packages/design/fonts/Geologica-Regular.woff2", weight: "400" },
    { path: "../../../packages/design/fonts/Geologica-SemiBold.woff2", weight: "600" },
    { path: "../../../packages/design/fonts/Geologica-Bold.woff2", weight: "700" },
  ],
  display: "swap",
});

const notoSerif = localFont({
  src: [
    { path: "../../../packages/design/fonts/NotoSerif-Medium.woff2", weight: "500" },
    { path: "../../../packages/design/fonts/NotoSerif-Black.woff2", weight: "900" },
  ],
  display: "swap",
  variable: "--font-noto-serif",
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: "BISZMUN",
  description: "MUN website",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
    notranslate: true,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noarchive: true,
      nosnippet: true,
      noimageindex: true,
      notranslate: true,
      nocache: true,
      "max-video-preview": 0,
      "max-image-preview": "none",
      "max-snippet": 0,
    },
  },
  referrer: "no-referrer",
  icons: { icon: { url: "/favicon.ico", type: "image/x-icon" } },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f5f5f5",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-app-loading="true"
      className={`${geologica.className} ${notoSerif.variable}`}
    >
      <body>
        <noscript>
          <style>{`[data-page-reveal]{visibility:visible!important}[data-page-loading]{display:none!important}`}</style>
        </noscript>
        <PageLoadingProvider>
          <Suspense fallback={null}>
            <NavigationLoadingBar />
          </Suspense>
          <ThemeProvider>
            <div data-page-viewport>{children}</div>
          </ThemeProvider>
        </PageLoadingProvider>
      </body>
    </html>
  );
}
