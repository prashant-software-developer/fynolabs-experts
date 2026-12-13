// The job board's hero drawing (14 Dec 2026, Prashant: "something different, very abstract"; he picked
// "Converge" from three sketches). Many thin lines, one per expert, flow from loose points on the left into
// one point, and leave it as a single blue line: many experts, one better model. No labels, no icons.
// Hairlines in the drawings' blue-grey, motion in violet, the result in the brand blue. Motion only when
// the visitor allows it; otherwise the finished drawing.
import type { CSSProperties } from "react";
import { cn } from "@/components/ui/cn";

const LINE = "hsl(220 26% 70%)";
const VIOLET = "hsl(246 100% 68%)";
const BLUE = "hsl(var(--primary))";

const FOCUS = { x: 360, y: 210 };
const END = { x: 512, y: 210 };

// The sources: a loose column, a little uneven, so it reads as people rather than a chart.
const SOURCES = [
  [58, 36], [86, 70], [44, 104], [74, 138], [96, 172], [52, 210], [88, 246], [62, 280], [40, 314], [82, 348], [60, 384],
].map(([x, y]) => ({ x, y }));

/** A soft curve from a source into the focus point. */
const curve = (s: { x: number; y: number }) => `M${s.x} ${s.y}C${s.x + 150} ${s.y} ${FOCUS.x - 110} ${FOCUS.y} ${FOCUS.x} ${FOCUS.y}`;

// Outer lines fainter than the middle ones, for depth.
const opacity = (i: number) => 0.35 + 0.5 * (1 - Math.abs(i - (SOURCES.length - 1) / 2) / ((SOURCES.length - 1) / 2));

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

const MOTION = `
@keyframes cv-draw { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
@keyframes cv-flow { to { stroke-dashoffset: -176 } }
@keyframes cv-halo { 0% { transform: scale(0.7); opacity: 0.45 } 100% { transform: scale(2.4); opacity: 0 } }
@media (prefers-reduced-motion: no-preference) {
  .cv-draw { animation: cv-draw 1.8s cubic-bezier(0.65, 0, 0.35, 1) both }
  .cv-flow { animation: cv-flow 5.5s linear infinite }
  .cv-halo { animation: cv-halo 2.8s ease-out infinite }
}
`;

export function ConvergeArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 560 420" preserveAspectRatio="xMidYMid meet" className={cn("block", className)} fill="none" aria-hidden focusable="false" shapeRendering="geometricPrecision">
      <style>{MOTION}</style>

      {/* Every line drawn in, one after another. */}
      {SOURCES.map((s, i) => (
        <path key={`l${i}`} d={curve(s)} pathLength={1} strokeDasharray="1" stroke={LINE} strokeOpacity={opacity(i)} strokeWidth="1" className="cv-draw" style={delay(80 + i * 70)} />
      ))}

      {/* Work moving along some of them, into the point. */}
      {SOURCES.filter((_, i) => i % 3 === 1).map((s, i) => (
        <path key={`f${i}`} d={curve(s)} stroke={VIOLET} strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="square" strokeDasharray="0.01 44" className="cv-flow" style={delay(-i * 1700)} />
      ))}

      {/* The sources. */}
      {SOURCES.map((s, i) => (
        <rect key={`s${i}`} x={s.x - 3.5} y={s.y - 3.5} width="7" height="7" fill={LINE} fillOpacity={0.55 + 0.4 * opacity(i)} />
      ))}

      {/* One line out: the result. */}
      <path d={`M${FOCUS.x} ${FOCUS.y}H${END.x - 9}`} stroke={BLUE} strokeWidth="1.5" pathLength={1} strokeDasharray="1" className="cv-draw" style={delay(900)} />
      <path d={`M${FOCUS.x} ${FOCUS.y}H${END.x - 9}`} stroke={BLUE} strokeOpacity="0.55" strokeWidth="3" strokeLinecap="square" strokeDasharray="0.01 44" className="cv-flow" />

      {/* The point where it all meets, breathing. */}
      <rect x={FOCUS.x - 6} y={FOCUS.y - 6} width="12" height="12" fill={BLUE} />
      <rect x={FOCUS.x - 13} y={FOCUS.y - 13} width="26" height="26" fill={BLUE} opacity="0.15" className="cv-halo" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
      <rect x={FOCUS.x - 16} y={FOCUS.y - 16} width="32" height="32" stroke={BLUE} strokeOpacity="0.25" strokeWidth="1" />

      {/* Where it lands. */}
      <rect x={END.x - 9} y={END.y - 9} width="18" height="18" stroke={BLUE} strokeWidth="1.5" fill="hsl(var(--background))" />
      <rect x={END.x - 3} y={END.y - 3} width="6" height="6" fill={BLUE} />
    </svg>
  );
}
