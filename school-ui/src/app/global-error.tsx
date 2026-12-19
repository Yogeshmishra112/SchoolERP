'use client'

/**
 * Last resort when the root layout itself fails. It replaces the whole document, so it carries
 * its own html, body and plain styles (the app's stylesheet and theme are not loaded here).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  console.error(error)
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui, sans-serif', background: '#f8fafc', color: '#0f172a' }}>
        <title>Something went wrong · School AI</title>
        <main style={{ maxWidth: 420, padding: 32, textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>School AI could not start this page</h1>
          <p style={{ color: '#475569', fontSize: 14, margin: '0 0 20px' }}>Nothing was lost. Try again, or reload the page. If it keeps happening, contact support.</p>
          <button type="button" onClick={() => retry()} style={{ padding: '8px 16px', borderRadius: 8, border: 0, background: '#2563eb', color: '#fff', fontSize: 14, cursor: 'pointer', marginRight: 8 }}>
            Try again
          </button>
          <button type="button" onClick={() => window.location.reload()} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontSize: 14, cursor: 'pointer' }}>
            Reload
          </button>
        </main>
      </body>
    </html>
  )
}
