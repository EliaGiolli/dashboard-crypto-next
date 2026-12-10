export interface ChartDataTableProps {
  /** Names the table for screen readers, e.g. "Capitalizzazione per criptovaluta". */
  caption: string
  /** Header of the label column and of the value column. */
  headers: [string, string]
  /** Already formatted: this component renders text, it does not format. */
  rows: { label: string; value: string }[]
}

/**
 * The text alternative for a chart, in a disclosure under it.
 *
 * Recharts draws an SVG that assistive tech cannot read, and the container's
 * `aria-label` only says *what* is plotted, not the values. This gives the
 * same figures as a real table. It sits in a native `<details>` so it costs
 * no space until asked for, needs no client JavaScript, and is just as useful
 * to a sighted user who wants the exact numbers.
 *
 * A server component; contrast on the card's slate-800 is slate-200 / 300.
 */
export function ChartDataTable({ caption, headers, rows }: ChartDataTableProps) {
  return (
    <details className="mt-4 text-sm text-slate-200">
      <summary className="cursor-pointer w-fit rounded text-violet-300 underline underline-offset-4 hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-400">
        Mostra i dati del grafico
      </summary>
      <table className="mt-3 w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-slate-600 text-slate-300">
            <th scope="col" className="py-2 pr-4 text-left font-semibold">
              {headers[0]}
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              {headers[1]}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-700">
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="py-2 pr-4 text-left font-normal">
                {row.label}
              </th>
              <td className="py-2 text-right tabular-nums">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}
