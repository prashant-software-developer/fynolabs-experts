"use client";
// Last resort when the root layout itself fails: plain HTML with inline styles (no app CSS here).
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "Inter, Arial, Helvetica, sans-serif", color: "#191d26", background: "#ffffff" }}>
        <main style={{ maxWidth: 420, margin: "0 auto", padding: "96px 24px", textAlign: "center" }}>
          <p style={{ margin: 0, fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase", color: "#205ff3" }}>FynoLabs</p>
          <h1 style={{ margin: "8px 0 12px", fontSize: 28, fontWeight: 300 }}>This page didn&apos;t load</h1>
          <p style={{ margin: "0 0 24px", fontSize: 14, lineHeight: 1.6, color: "#6f7480" }}>
            Try again in a moment. If it keeps happening, write to <a href="mailto:hello@fynolabs.si" style={{ color: "#191d26" }}>hello@fynolabs.si</a>
            {error.digest ? ` and mention code ${error.digest}` : ""}.
          </p>
          <button type="button" onClick={reset} style={{ height: 36, padding: "0 16px", border: 0, borderRadius: 4, background: "#205ff3", color: "#ffffff", fontSize: 14, fontWeight: 500, cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
