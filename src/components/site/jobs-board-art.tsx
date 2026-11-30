// The job board's hero drawing, as on the FynoLabs website's /jobs page (Main Website - FyonLabs:
// JobsBoardArt in src/components/fyno/landing/LandingArt.tsx): six fields, each line leading to one
// board of open roles. Hairlines in the drawings' blue-grey, work moving along the lines in violet,
// the brand blue for the board. Motion only when the visitor allows it; otherwise the finished drawing.
import type { CSSProperties, SVGProps } from "react";
import { JOB_AREAS } from "@/components/jobs/job-area";
import { cn } from "@/components/ui/cn";

const LINE = "hsl(220 26% 70%)"; // the website's --art-line
const FAINT = "hsl(220 26% 70% / 0.45)";
const VIOLET = "hsl(246 100% 68%)"; // the website's --ai-violet
const BLUE = "hsl(var(--primary))";

const FIELDS = JOB_AREAS.filter((a) => a.key !== "general").map((a, i) => ({ y: 40 + i * 64, icon: a.icon }));
const BOARD = { x: 248, y: 84, w: 272, h: 252 };
const ROWS = [0, 1, 2, 3, 4];
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

/** A square node centred on (x, y), half-size r. */
const Sq = ({ x, y, r, ...rest }: { x: number; y: number; r: number } & Omit<SVGProps<SVGRectElement>, "x" | "y">) => <rect x={x - r} y={y - r} width={r * 2} height={r * 2} {...rest} />;

const MOTION = `
@keyframes jba-draw { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
@keyframes jba-flow { to { stroke-dashoffset: -240 } }
@keyframes jba-halo { 0% { transform: scale(0.6); opacity: 0.5 } 100% { transform: scale(2.2); opacity: 0 } }
@media (prefers-reduced-motion: no-preference) {
  .jba-draw { animation: jba-draw 1.8s cubic-bezier(0.65, 0, 0.35, 1) both }
  .jba-flow { animation: jba-flow 6s linear infinite }
  .jba-halo { animation: jba-halo 2.4s ease-out infinite }
}
`;

export function JobsBoardArt({ className }: { className?: string }) {
  const entries = FIELDS.map(({ y }, i) => {
    const ty = BOARD.y + 64 + i * 32;
    return `M90 ${y}C170 ${y} 170 ${ty} ${BOARD.x} ${ty}`;
  });
  const rowY = (r: number) => BOARD.y + 62 + r * 38;
  const labels: [number, string][] = [
    [68, "Your field"],
    [BOARD.x + BOARD.w / 2, "Open roles"],
  ];
  return (
    <svg viewBox="0 0 560 420" preserveAspectRatio="xMidYMid meet" className={cn("block", className)} fill="none" aria-hidden focusable="false" shapeRendering="geometricPrecision">
      <style>{MOTION}</style>
      {/* The fields. */}
      {FIELDS.map(({ y }) => (
        <Sq key={y} x={68} y={y} r={22} stroke={FAINT} strokeWidth="1" />
      ))}
      <g stroke={LINE} strokeOpacity="0.8" strokeWidth="1.25" strokeLinecap="square" strokeLinejoin="miter">
        {FIELDS.map(({ y, icon }) => (
          <path key={y} d={icon} transform={`translate(68 ${y}) scale(0.85)`} />
        ))}
      </g>

      {/* Every field leads to the same board. */}
      {entries.map((d, i) => (
        <path key={i} d={d} pathLength={1} strokeDasharray="1" stroke={FAINT} strokeWidth="1" className="jba-draw" style={delay(120 + i * 90)} />
      ))}
      {entries.map((d, i) => (
        <path key={`f${i}`} d={d} stroke={VIOLET} strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="square" strokeDasharray="0.01 48" className="jba-flow" style={delay(-i * 500)} />
      ))}

      {/* The board: a window with a list of roles. */}
      <rect x={BOARD.x} y={BOARD.y} width={BOARD.w} height={BOARD.h} stroke={BLUE} fill="hsl(var(--background))" strokeWidth="1.25" />
      <path d={`M${BOARD.x} ${BOARD.y + 28}h${BOARD.w}`} stroke={BLUE} strokeWidth="1" />
      {[0, 1, 2].map((d) => (
        <Sq key={d} x={BOARD.x + 16 + d * 12} y={BOARD.y + 14} r={3} stroke={BLUE} strokeWidth="1" />
      ))}
      <path d={`M${BOARD.x + 72} ${BOARD.y + 14}h${BOARD.w - 88}`} stroke={LINE} strokeOpacity="0.35" strokeWidth="1" />

      {ROWS.map((r) => {
        const y = rowY(r);
        const live = r === 0;
        return (
          <g key={r}>
            <path d={`M${BOARD.x + 18} ${y}h${120 - (r % 3) * 24}M${BOARD.x + 18} ${y + 11}h${70 - (r % 2) * 18}`} stroke={LINE} strokeOpacity={live ? 0.9 : 0.45} strokeWidth="1" />
            {live ? (
              <>
                <Sq x={BOARD.x + BOARD.w - 52} y={y + 5} r={4} fill={BLUE} />
                <Sq x={BOARD.x + BOARD.w - 52} y={y + 5} r={9} fill={BLUE} opacity="0.2" className="jba-halo" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
              </>
            ) : null}
            <path
              d={`M${BOARD.x + BOARD.w - 28} ${y + 9}l8-8M${BOARD.x + BOARD.w - 26} ${y + 1}h6v6`}
              stroke={live ? BLUE : LINE}
              strokeOpacity={live ? 1 : 0.6}
              strokeWidth="1.25"
              strokeLinecap="square"
            />
            {r < ROWS.length - 1 ? <path d={`M${BOARD.x + 18} ${y + 24}h${BOARD.w - 36}`} stroke={FAINT} strokeWidth="1" /> : null}
          </g>
        );
      })}

      {labels.map(([x, text]) => (
        <text key={text} x={x} y="404" textAnchor="middle" fill={LINE} style={{ fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>
          {text}
        </text>
      ))}
    </svg>
  );
}
