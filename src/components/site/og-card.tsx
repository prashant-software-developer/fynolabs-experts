// The share image (Open Graph, 1200 x 630 PNG) for the job board and each job page. LinkedIn, X,
// WhatsApp and Slack don't show SVG previews, so the site draws this one with next/og.
// House style: white, lots of space, a short headline, the blue accent. Only public job fields.

export const OG_SIZE = { width: 1200, height: 630 };

const INK = "#191d26";
const MUTED = "#6f7480";
const BLUE = "#205ff3";

/** The FynoLabs mark, simplified: a round disc of horizontal bars. */
function Mark({ size }: { size: number }) {
  const bars = 7;
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: size, height: size, borderRadius: size, overflow: "hidden" }}>
      {Array.from({ length: bars }, (_, i) => (
        <div key={i} style={{ display: "flex", height: size / (bars * 1.6), background: INK }} />
      ))}
    </div>
  );
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function OgCard({ siteName, host, eyebrow, title, line, meta = [] }: { siteName: string; host: string; eyebrow: string; title: string; line?: string | null; meta?: string[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", background: "#ffffff", padding: "64px 80px", fontFamily: "sans-serif", color: INK }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <Mark size={52} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", fontSize: 30 }}>{siteName}</div>
          <div style={{ display: "flex", fontSize: 16, letterSpacing: 3, color: BLUE }}>EXPERT JOBS</div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <div style={{ display: "flex", fontSize: 20, letterSpacing: 3, color: BLUE }}>{clip(eyebrow.toUpperCase(), 60)}</div>
        <div style={{ display: "flex", fontSize: title.length > 48 ? 58 : 68, lineHeight: 1.1, maxWidth: 1000 }}>{clip(title, 90)}</div>
        {line ? <div style={{ display: "flex", fontSize: 28, lineHeight: 1.4, color: MUTED, maxWidth: 980 }}>{clip(line, 150)}</div> : null}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "2px solid #e1e3e8", paddingTop: 26, fontSize: 24, color: MUTED }}>
        <div style={{ display: "flex" }}>{meta.filter(Boolean).join("  ·  ")}</div>
        <div style={{ display: "flex", color: BLUE }}>{host}</div>
      </div>
    </div>
  );
}
