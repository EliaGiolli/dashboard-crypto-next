/**
 * The share-card layout behind every `opengraph-image.tsx`.
 *
 * Rendered by `ImageResponse` (Satori), not by React DOM: inline styles only,
 * flexbox only (no grid), and every element with more than one child needs
 * `display: flex`. Tailwind classes would be silently ignored.
 *
 * Colours are the app's own: slate-900 background, violet-400/500 accents.
 */

interface OgCardProps {
  title: string
  subtitle: string
  /** A data: URL. Remote URLs would make a slow logo host fail the image. */
  logo?: string
}

export function OgCard({ title, subtitle, logo }: OgCardProps) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
        color: '#f1f5f9',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
        {logo && (
          // Satori renders <img>; next/image does not apply here.
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img src={logo} width={128} height={128} />
        )}
        <div style={{ display: 'flex', fontSize: 88, fontWeight: 700 }}>
          {title}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          fontSize: 40,
          color: '#cbd5e1',
          lineHeight: 1.3,
          maxWidth: 1000,
        }}
      >
        {subtitle}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          fontSize: 36,
          fontWeight: 700,
          color: '#a78bfa',
        }}
      >
        <div
          style={{
            display: 'flex',
            width: 20,
            height: 20,
            borderRadius: 10,
            background: '#8b5cf6',
          }}
        />
        NexCoin
      </div>
    </div>
  )
}
