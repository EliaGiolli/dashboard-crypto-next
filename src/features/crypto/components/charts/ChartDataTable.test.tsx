import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ChartDataTable } from './ChartDataTable'

const props = {
  caption: 'Capitalizzazione di mercato per criptovaluta',
  headers: ['Criptovaluta', 'Capitalizzazione'] as [string, string],
  rows: [
    { label: 'Bitcoin (BTC)', value: '$1.000,00' },
    { label: 'Ethereum (ETH)', value: '$500,00' },
  ],
}

describe('ChartDataTable', () => {
  // jsdom does not hide a closed <details>' content from queries, so the
  // disclosure's state is asserted directly rather than through visibility.
  it('is collapsed until the user asks for the data', async () => {
    render(<ChartDataTable {...props} />)
    const summary = screen.getByText('Mostra i dati del grafico')
    const details = summary.closest('details')

    expect(details).not.toHaveAttribute('open')
    await userEvent.click(summary)
    expect(details).toHaveAttribute('open')
  })

  it('reveals a named table with one row per data point', async () => {
    render(<ChartDataTable {...props} />)

    await userEvent.click(screen.getByText('Mostra i dati del grafico'))

    const table = screen.getByRole('table', { name: props.caption })
    expect(within(table).getByRole('rowheader', { name: 'Bitcoin (BTC)' })).toBeInTheDocument()
    expect(within(table).getByRole('cell', { name: '$500,00' })).toBeInTheDocument()
    expect(within(table).getAllByRole('row')).toHaveLength(3)
  })
})
