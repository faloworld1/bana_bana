import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { Providers } from "@/components/Providers";
import { APP_NAME } from "@/lib/constants";
import { PAGE_META } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const figtree = Figtree({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: PAGE_META.home.title, template: `%s · ${APP_NAME}` },
  description: PAGE_META.home.description,
  applicationName: APP_NAME,
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
  },
  // Aperçu de partage (WhatsApp, Facebook, X) ; l'image vient de app/opengraph-image.tsx.
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    locale: "fr_SN",
    title: PAGE_META.home.title,
    description: PAGE_META.home.description,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: PAGE_META.home.title, description: PAGE_META.home.description },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className={`${figtree.variable} font-sans antialiased min-h-screen text-ink`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
