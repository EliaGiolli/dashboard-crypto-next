import Link from "next/link";

import { buttonVariants } from "@/shared/ui/button-variants";

/**
 * Rendered when `crypto/[id]/page.tsx` calls `notFound()`: an id that is not
 * shaped like a CoinGecko slug, or one CoinGecko answers 404 for.
 *
 * It sits inside the `/crypto` layout, so the coin sidebar stays available
 * as a way out. The response is still a 200 (the shell streamed before the
 * lookup finished) with `noindex` added by Next, which is a correct soft 404.
 */
export default function CoinNotFound() {
  return (
    <section
      aria-labelledby="coin-not-found-title"
      className="bg-slate-400 min-h-screen p-8 pb-20 sm:p-20 flex flex-col items-center justify-center gap-6 text-center"
    >
      <h1
        id="coin-not-found-title"
        className="text-3xl font-bold text-violet-700"
      >
        Criptovaluta non trovata
      </h1>
      <p className="text-slate-800">
        Non esiste nessuna criptovaluta a questo indirizzo. Controlla il nome
        oppure scegline una dall&apos;elenco.
      </p>
      <Link href="/crypto" className={buttonVariants()}>
        Torna alle criptovalute
      </Link>
    </section>
  );
}
