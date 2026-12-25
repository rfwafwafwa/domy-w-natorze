import type { Metadata } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

const siteUrl = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Domy w Naturze — wyjątkowe domki w Polsce",
    template: "%s · Domy w Naturze",
  },
  description:
    "Znajdź swoje miejsce blisko natury. Wyjątkowe domki z jacuzzi, sauną i balią w górach, nad jeziorem i w lesie. Rezerwacja online, płatność BLIK, przelewem lub kartą.",
  keywords: [
    "domki w górach",
    "domki nad jeziorem",
    "domki z jacuzzi",
    "domki z sauną",
    "domki w lesie",
    "noclegi premium Polska",
    "rezerwacja domków online",
  ],
  authors: [{ name: "Domy w Naturze" }],
  openGraph: {
    type: "website",
    locale: "pl_PL",
    siteName: "Domy w Naturze",
    title: "Domy w Naturze — wyjątkowe domki w Polsce",
    description: "Wyjątkowe domki, niezwykłe widoki i chwile, których nie zapomnisz.",
    url: siteUrl,
    images: [
      {
        url: "https://images.pexels.com/photos/9211814/pexels-photo-9211814.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200",
        width: 1200,
        height: 630,
        alt: "Domek w lesie — Domy w Naturze",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
  alternates: { canonical: "/" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;
  return (
    <html lang="pl">
      <body className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        {gaId ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="ga-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}gtag('js', new Date());gtag('config', '${gaId}');`}
            </Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
