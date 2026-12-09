// "Four ways to stay in the loop" as a line drawing (9 Dec 2026, Prashant: "present it in a subtle,
// illustrative way"), in the board hero's style (src/components/site/jobs-board-art.tsx): you in the
// middle, the four ways around you on one loop, updates moving along the loop and in to you. Hairlines in
// the drawings' blue-grey, motion in violet, you in the brand blue. Hovering a way's row below lights its
// node here (CSS :has on the section). Motion only when the visitor allows it.
import type { CSSProperties, SVGProps } from "react";
import { cn } from "@/components/ui/cn";
import { LOOP_ICONS, type LoopIconKey } from "./loop-icons";

const LINE = "hsl(220 26% 70%)";
const FAINT = "hsl(220 26% 70% / 0.45)";
const VIOLET = "hsl(246 100% 68%)";
const BLUE = "hsl(var(--primary))";

// A compact drawing (640 wide), so its labels stay readable in a half-width column.
const LOOP = "M120 72H520A80 80 0 0 1 520 232H120A80 80 0 0 1 120 72Z";
const CARD = { x: 260, y: 108, w: 120, h: 88 };

/** The four nodes on the loop, clockwise from the top left, and their spoke in to you. */
const NODES: { x: number; y: number; label: string; spoke: string; labelY: number }[] = [
  { x: 205, y: 72, label: "Profile", spoke: `M205 94C205 120 232 130 ${CARD.x} 130`, labelY: 36 },
  { x: 435, y: 72, label: "Discord", spoke: `M435 94C435 120 408 130 ${CARD.x + CARD.w} 130`, labelY: 36 },
  { x: 435, y: 232, label: "WhatsApp", spoke: `M435 210C435 184 408 174 ${CARD.x + CARD.w} 174`, labelY: 280 },
  { x: 205, y: 232, label: "LinkedIn", spoke: `M205 210C205 184 232 174 ${CARD.x} 174`, labelY: 280 },
];

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });
const Sq = ({ x, y, r, ...rest }: { x: number; y: number; r: number } & Omit<SVGProps<SVGRectElement>, "x" | "y">) => <rect x={x - r} y={y - r} width={r * 2} height={r * 2} {...rest} />;

const STYLE = `
@keyframes stl-draw { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
@keyframes stl-flow { to { stroke-dashoffset: -240 } }
@keyframes stl-halo { 0% { transform: scale(0.6); opacity: 0.5 } 100% { transform: scale(2.2); opacity: 0 } }
@media (prefers-reduced-motion: no-preference) {
  .stl-draw { animation: stl-draw 1.6s cubic-bezier(0.65, 0, 0.35, 1) both }
  .stl-flow { animation: stl-flow 7s linear infinite }
  .stl-halo { animation: stl-halo 2.4s ease-out infinite }
}
.stl-box, .stl-icon { transition: stroke 200ms, stroke-opacity 200ms }
${[1, 2, 3, 4].map((n) => `.stl-section:has([data-way="${n}"]:hover) .stl-n${n} .stl-box, .stl-section:has([data-way="${n}"]:focus-visible) .stl-n${n} .stl-box { stroke: ${BLUE} }
.stl-section:has([data-way="${n}"]:hover) .stl-n${n} .stl-icon, .stl-section:has([data-way="${n}"]:focus-visible) .stl-n${n} .stl-icon { stroke: ${BLUE}; stroke-opacity: 1 }`).join("\n")}
`;

export function StayInTheLoopArt({ icons, className }: { icons: LoopIconKey[]; className?: string }) {
  return (
    <svg viewBox="0 0 640 296" preserveAspectRatio="xMidYMid meet" className={cn("block", className)} fill="none" aria-hidden focusable="false" shapeRendering="geometricPrecision">
      <style>{STYLE}</style>

      {/* The loop, drawn in, with updates moving round it. */}
      <path d={LOOP} pathLength={1} strokeDasharray="1" stroke={FAINT} strokeWidth="1" className="stl-draw" />
      <path d={LOOP} stroke={VIOLET} strokeOpacity="0.4" strokeWidth="2.5" strokeLinecap="square" strokeDasharray="0.01 60" className="stl-flow" />

      {/* Each way reaches you. */}
      {NODES.map((n, i) => (
        <path key={`s${i}`} d={n.spoke} pathLength={1} strokeDasharray="1" stroke={FAINT} strokeWidth="1" className="stl-draw" style={delay(300 + i * 120)} />
      ))}
      {NODES.map((n, i) => (
        <path key={`f${i}`} d={n.spoke} stroke={VIOLET} strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="square" strokeDasharray="0.01 40" className="stl-flow" style={delay(-i * 900)} />
      ))}

      {/* You: a profile card, with a new update arriving. */}
      <rect x={CARD.x} y={CARD.y} width={CARD.w} height={CARD.h} stroke={BLUE} fill="hsl(var(--background))" strokeWidth="1.25" />
      <path d={`M${CARD.x} ${CARD.y + 24}h${CARD.w}`} stroke={BLUE} strokeWidth="1" />
      {[0, 1, 2].map((d) => (
        <Sq key={d} x={CARD.x + 14 + d * 11} y={CARD.y + 12} r={2.5} stroke={BLUE} strokeWidth="1" />
      ))}
      <Sq x={CARD.x + 28} y={CARD.y + 55} r={11} stroke={LINE} strokeWidth="1.25" />
      <path d={`M${CARD.x + 48} ${CARD.y + 50}h48M${CARD.x + 48} ${CARD.y + 62}h30`} stroke={LINE} strokeOpacity="0.8" strokeWidth="1" />
      <Sq x={CARD.x + CARD.w - 14} y={CARD.y + 12} r={3.5} fill={BLUE} />
      <Sq x={CARD.x + CARD.w - 14} y={CARD.y + 12} r={8} fill={BLUE} opacity="0.2" className="stl-halo" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
      <text x={CARD.x + CARD.w / 2} y={CARD.y + CARD.h + 20} textAnchor="middle" fill={LINE} style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase" }}>
        You
      </text>

      {/* The four ways, on the loop. */}
      {NODES.map((n, i) => (
        <g key={`n${i}`} className={`stl-n${i + 1}`}>
          <Sq x={n.x} y={n.y} r={22} fill="hsl(var(--background))" stroke={LINE} strokeOpacity="0.7" strokeWidth="1" className="stl-box" />
          <path d={LOOP_ICONS[icons[i] ?? "profile"]} transform={`translate(${n.x} ${n.y}) scale(0.9)`} stroke={LINE} strokeOpacity="0.85" strokeWidth="1.25" strokeLinecap="square" strokeLinejoin="miter" className="stl-icon" />
          <text x={n.x} y={n.labelY} textAnchor="middle" style={{ fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            <tspan fill={BLUE}>{String(i + 1).padStart(2, "0")}</tspan>
            <tspan fill={LINE} dx="8">
              {n.label}
            </tspan>
          </text>
        </g>
      ))}
    </svg>
  );
}
