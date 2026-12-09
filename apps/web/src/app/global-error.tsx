"use client";

/** Last resort when even the app frame fails. Plain HTML, because the normal layout did not load. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, display: "grid", placeItems: "center", minHeight: "100vh", background: "#f5f6f8", color: "#0f172a" }}>
        <main style={{ maxWidth: 480, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, marginBottom: 12 }}>Nirmaan ImpactHub didn&apos;t load</h1>
          <p style={{ color: "#56657d", lineHeight: 1.6 }}>Something went wrong on our side. Anything you saved earlier is safe.</p>
          <button onClick={reset} style={{ marginTop: 24, height: 40, padding: "0 16px", borderRadius: 8, border: 0, background: "#1d4ed8", color: "#fff", fontSize: 14, cursor: "pointer" }}>
            Try again
          </button>
          {error.digest ? <p style={{ marginTop: 24, fontSize: 12, color: "#56657d" }}>Reference: {error.digest}</p> : null}
        </main>
      </body>
    </html>
  );
}
