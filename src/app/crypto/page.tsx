import { Suspense } from "react";

import { TableCryptoData, getMarkets, parseCurrency } from "@/features/crypto";
import { getWatchlist } from "@/features/watchlist";
import { SkeletonComponent } from "@/shared/ui/SkeletonComponent";
import type { Metadata } from "next";
import { pageMetadata } from "@/core/config/siteMetadata";

export const metadata: Metadata = pageMetadata({
  title: "Le nostre criptovalute",
  description:
    "Prezzi, capitalizzazione di mercato e variazioni nelle 24 ore delle principali criptovalute.",
  path: "/crypto",
});

/**
 * The markets are cached across users; the watchlist is cached per user and
 * needs the session. Neither depends on the other, so they are fetched in
 * parallel rather than one after the other.
 */
async function MarketsTable({
  searchParams,
}: {
  searchParams: PageProps<"/crypto">["searchParams"];
}) {
  const { currency } = await searchParams;
  const resolved = parseCurrency(currency);
  const [markets, watchlist] = await Promise.all([
    getMarkets(10, resolved),
    getWatchlist(),
  ]);

  return (
    <TableCryptoData
      markets={markets}
      currency={resolved}
      watchlist={watchlist}
    />
  );
}

export default function CryptoPage(props: PageProps<"/crypto">) {
  return (
    <section
      aria-labelledby="crypto-title"
      className="bg-slate-400 items-center justify-items-center min-h-screen p-8 pb-20 gap-16 sm:p-20"
    >
      {/*
        The heading the `aria-labelledby` was already pointing at. Nothing in
        this subtree rendered `id="main-title"`, so the region had no
        accessible name and the page had no <h1> at all.
      */}
      <h1
        id="crypto-title"
        className="text-3xl md:text-4xl font-bold text-violet-700 mb-8 text-center"
      >
        Le nostre criptovalute
      </h1>

      <Suspense fallback={<SkeletonComponent />}>
        <MarketsTable searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
