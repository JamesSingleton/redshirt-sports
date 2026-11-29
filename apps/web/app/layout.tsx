import "./styles/redshirt.css";

import {
  PUBLISHED_FETCH_OPTIONS,
  SanityLive,
} from "@redshirt-sports/sanity/live";
import { Toaster } from "@redshirt-sports/ui/components/toast";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { draftMode } from "next/headers";
import { connection } from "next/server";
import {
  perspectiveChangeAction,
  variantChangeAction,
} from "next-sanity/visual-editing/server-actions";
import { Suspense } from "react";
import { preconnect, prefetchDNS } from "react-dom";

import {
  CachedBreakingNewsServer,
  DraftAwareBreakingNews,
} from "@/components/breaking-news";
import { CachedFooterServer, FooterSkeleton } from "@/components/footer";
import { CachedCombinedJsonLd } from "@/components/json-ld";
import {
  LazyDisableDraftMode,
  LazyVisualEditing,
} from "@/components/lazy-draft-tools";
import { CachedNavbarServer } from "@/components/navbar";
import { NavbarSkeleton } from "@/components/navbar-skeleton";
import { Providers } from "@/components/providers";
import {
  DraftAwareFooter,
  DraftAwareJsonLd,
  DraftAwareNavbar,
} from "@/components/root-layout-chrome";
import { getRootMetadata } from "@/lib/seo";

export const viewport: Viewport = {
  themeColor: "#E80022",
};

export const metadata: Metadata = getRootMetadata();

async function MetadataConnectionMarker() {
  await connection();
  return null;
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  preconnect("https://cdn.sanity.io");
  prefetchDNS("https://cdn.sanity.io");
  const { isEnabled: isDraftMode } = await draftMode();

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${GeistSans.variable} flex min-h-screen flex-col font-sans antialiased`}
      >
        <Providers>
          {isDraftMode ? (
            <Suspense fallback={<NavbarSkeleton />}>
              <DraftAwareNavbar />
            </Suspense>
          ) : (
            <CachedNavbarServer {...PUBLISHED_FETCH_OPTIONS} />
          )}
          {isDraftMode ? (
            <Suspense fallback={null}>
              <DraftAwareBreakingNews />
            </Suspense>
          ) : (
            <CachedBreakingNewsServer {...PUBLISHED_FETCH_OPTIONS} />
          )}
          <main id="main" className="min-h-dvh min-w-0 flex-1 overflow-x-clip">
            {children}
          </main>
          <Suspense fallback={null}>
            <MetadataConnectionMarker />
          </Suspense>
          {isDraftMode ? (
            <Suspense fallback={<FooterSkeleton />}>
              <DraftAwareFooter />
            </Suspense>
          ) : (
            <CachedFooterServer {...PUBLISHED_FETCH_OPTIONS} />
          )}
        </Providers>
        <Toaster />
        {/*
          waitFor="function" (production only): published events reach the
          browser after the `cache-invalidate` Sanity Function has expired the
          tags, and each tab then just calls router.refresh(). Without it,
          every open tab runs revalidateTag itself, repeating the function's
          work once per tab. The function only revalidates the production
          site, so previews and local dev keep revalidating themselves.
          next-sanity ignores waitFor in draft mode.
        */}
        <SanityLive
          includeDrafts={isDraftMode}
          waitFor={
            process.env.VERCEL_ENV === "production" ? "function" : undefined
          }
        />
        {isDraftMode ? (
          <>
            <LazyVisualEditing
              onPerspectiveChange={perspectiveChangeAction}
              onVariantChange={variantChangeAction}
            />
            <LazyDisableDraftMode />
          </>
        ) : null}
        {isDraftMode ? (
          <Suspense>
            <DraftAwareJsonLd />
          </Suspense>
        ) : (
          <CachedCombinedJsonLd {...PUBLISHED_FETCH_OPTIONS} />
        )}
      </body>
    </html>
  );
}
