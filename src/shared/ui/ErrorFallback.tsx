'use client'

import { useEffect } from 'react'
import { Ban } from 'lucide-react'

import { Button } from '@/shared/ui/button'

export interface ErrorFallbackProps {
  error: Error & { digest?: string }
  reset: () => void
}

/**
 * The UI behind every route-level `error.tsx`. `app/error.tsx` and
 * `app/crypto/error.tsx` were byte-for-byte copies; both now render this.
 *
 * Accessibility, against WCAG AA (4.5:1 for normal text):
 * - Colours: the old red-500 / red-400 / slate-200 on red-200 measured
 *   2.60 / 1.91 / 1.17. Now red-800 heading 7.60, slate-800 text 13.37,
 *   slate-600 code 6.93, all on red-50; the button stays white on red-600
 *   (4.83).
 * - The heading and message sit in a `role="alert"` region, so a screen
 *   reader announces the failure when the boundary replaces the page instead
 *   of leaving the user on silently swapped content. The button is outside
 *   it, so "Riprova" is not read as part of the announcement.
 * - A fixed Italian message instead of `error.message`. In production Next
 *   replaces Server Component errors with a generic English sentence, and in
 *   development the raw text (e.g. "CoinGecko request failed…") means nothing
 *   to a user; under `lang="it"` either would also be read with Italian
 *   pronunciation. The full error still goes to the console, and the digest
 *   is shown so a report can be matched to the server log.
 */
export function ErrorFallback({ error, reset }: ErrorFallbackProps) {
  useEffect(() => {
    console.error('Route error:', error)
  }, [error])

  return (
    <div className="bg-red-50 text-slate-800 flex flex-col items-center justify-center min-h-screen p-8 text-center gap-6">
      <div role="alert" className="flex flex-col items-center gap-3">
        <h2 className="flex items-center gap-2 text-2xl font-bold text-red-800">
          <Ban size={30} aria-hidden="true" />
          Qualcosa è andato storto
          <span aria-hidden="true">💥</span>
        </h2>
        <p>
          Non è stato possibile caricare questa pagina. Riprova tra qualche
          istante.
        </p>
        {error.digest && (
          <p className="text-sm text-slate-600">
            Codice errore: <code>{error.digest}</code>
          </p>
        )}
      </div>
      <Button onClick={() => reset()} variant="error">
        Riprova
      </Button>
    </div>
  )
}
