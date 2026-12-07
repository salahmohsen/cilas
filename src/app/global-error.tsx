'use client'

/**
 * When a root layout fails, nothing of the site is left: no styles, fonts,
 * theme or messages. So this page brings its own, in both languages, in the
 * public theme's two grounds.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong — CILAS</title>
        <style>{`
          :root { color-scheme: light dark; }
          body { margin: 0; min-height: 100svh; display: grid; place-items: center;
            background: #fdfdfc; color: #21201c; font: 16px/1.5 system-ui, sans-serif; }
          main { width: min(100% - 32px, 440px); display: grid; gap: 24px; }
          h1 { margin: 0; font-size: 28px; font-weight: 500; line-height: 1.2; }
          h2 { margin: 0; font-size: 22px; font-weight: 500; line-height: 1.3; }
          p { margin: 8px 0 0; color: #63635e; }
          button { justify-self: start; height: 40px; padding: 0 20px; border: 0; border-radius: 0;
            background: #21201c; color: #fdfdfc; font-family: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
          button:focus-visible { outline: 2px solid #21201c; outline-offset: 2px; }
          @media (prefers-color-scheme: dark) {
            body { background: #0a0a09; color: #eeeeec; }
            p { color: #b5b3ad; }
            button { background: #eeeeec; color: #0a0a09; }
            button:focus-visible { outline-color: #eeeeec; }
          }
        `}</style>
        <main>
          <section>
            <h1>Something went wrong</h1>
            <p>The site did not load. Try again in a moment.</p>
          </section>
          <section dir="rtl" lang="ar">
            <h2>حدث خطأ ما</h2>
            <p>لم يُحمَّل الموقع. حاول مرة أخرى بعد قليل.</p>
          </section>
          <button onClick={retry} type="button">
            Try again · حاول مرة أخرى
          </button>
        </main>
      </body>
    </html>
  )
}
