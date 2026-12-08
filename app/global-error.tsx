'use client';

/**
 * Last resort when the root layout itself fails. It replaces the whole document, so it cannot use
 * the site's fonts, providers or components: plain, self-contained markup only.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f8f5f0',
          color: '#1a1714',
          fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
          textAlign: 'center',
          padding: '2rem',
        }}
      >
        <main>
          <h1 style={{ fontWeight: 400, fontSize: '2rem', margin: '0 0 1rem' }}>
            The store is briefly unavailable
          </h1>
          <p style={{ color: '#5f5850', margin: '0 0 2rem' }}>Please try again in a moment.</p>
          <button
            type="button"
            onClick={reset}
            style={{
              background: '#1a1714',
              color: '#f8f5f0',
              border: 0,
              padding: '0.9rem 2rem',
              fontSize: '0.8125rem',
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              minHeight: '44px',
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
