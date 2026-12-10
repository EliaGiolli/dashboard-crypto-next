import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ErrorFallback } from './ErrorFallback'

const error = Object.assign(new Error('CoinGecko request failed: 500'), {
  digest: 'abc123',
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ErrorFallback', () => {
  it('announces the failure in an alert region', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ErrorFallback error={error} reset={() => {}} />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Qualcosa è andato storto')
    expect(alert).toHaveTextContent('Riprova tra qualche istante')
  })

  it('keeps the retry button out of the announcement', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ErrorFallback error={error} reset={() => {}} />)

    expect(screen.getByRole('alert')).not.toContainElement(
      screen.getByRole('button', { name: 'Riprova' })
    )
  })

  it('shows an Italian message and the digest, never the raw error text', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ErrorFallback error={error} reset={() => {}} />)

    expect(screen.queryByText(/CoinGecko request failed/)).not.toBeInTheDocument()
    expect(screen.getByText('abc123')).toBeInTheDocument()
  })

  it('still logs the full error for debugging', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ErrorFallback error={error} reset={() => {}} />)

    expect(log).toHaveBeenCalledWith('Route error:', error)
  })

  it('calls reset when the user retries', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reset = vi.fn()
    render(<ErrorFallback error={error} reset={reset} />)

    await userEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    expect(reset).toHaveBeenCalledOnce()
  })
})
