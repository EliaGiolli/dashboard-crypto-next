'use client'

import { ErrorFallback, type ErrorFallbackProps } from '@/shared/ui/ErrorFallback'

/**
 * Same UI as `app/error.tsx`, kept as its own boundary on purpose: it catches
 * errors *inside* the `/crypto` layout, so the coin sidebar stays usable
 * instead of the whole layout being replaced.
 */
export default function Error(props: ErrorFallbackProps) {
  return <ErrorFallback {...props} />
}
