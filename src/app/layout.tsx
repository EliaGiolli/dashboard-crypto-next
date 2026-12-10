import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  TITLE_TEMPLATE,
  baseOpenGraph,
  baseTwitter,
} from "@/core/config/siteMetadata";

//Components
import Navbar from "@/shared/layouts/Navbar";
import { Footer } from "@/shared/layouts/Footer";
import { AuthNav } from "@/features/auth";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  title: {
    // A template needs a default; child routes then set only their own name.
    default: SITE_NAME,
    template: TITLE_TEMPLATE,
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    ...baseOpenGraph,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    // No `url` here: every child route without its own openGraph inherits this
    // object, so a root og:url would make every page claim to be the homepage.
  },
  twitter: {
    // Large card in anticipation of app/opengraph-image.tsx (later in Phase 6),
    // which Next attaches to og:image and twitter:image automatically.
    ...baseTwitter,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
};

/** Placeholder the width of the auth control, so the navbar does not jump. */
function AuthNavFallback() {
  return <div className="h-[30px] w-[30px] md:w-24" aria-hidden="true" />;
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Every string in the UI is Italian; screen readers pick their voice and
    // pronunciation from this attribute.
    <html lang="it">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
      {/*
        AuthNav reads the session, which is a runtime API. Without this
        boundary it would make every route in the app dynamic — under
        cacheComponents it fails the build outright. Inside it, the static
        shell prerenders and only the auth control streams in.
      */}
      <Navbar
        authSlot={
          <Suspense fallback={<AuthNavFallback />}>
            <AuthNav />
          </Suspense>
        }
      />
        {children}
      <Footer />
      </body>
    </html>
  );
}
