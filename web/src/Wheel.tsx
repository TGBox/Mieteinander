import type { User } from "./api";
import { tintOf } from "./Colors";

const C = 130;
const point = (radius: number, angle: number) =>
  `${(C + radius * Math.sin(angle)).toFixed(2)} ${(C - radius * Math.cos(angle)).toFixed(2)}`;
const short = (text: string) =>
  text.length > 13 ? `${text.slice(0, 12)}…` : text;

/** Rooms on the rim, people inside. Whoever has the week off sits at "Frei". */
export function Wheel({
  slots,
}: {
  slots: { room: string; user: User | undefined }[];
}) {
  const step = (2 * Math.PI) / slots.length;
  const label = slots
    .map((s) => `${s.room}: ${s.user?.name ?? "niemand"}`)
    .join(", ");
  return (
    <svg className="wheel" role="img" aria-label={label} viewBox="0 0 260 260">
      <circle cx={C} cy={C} r="127" className="rim" />
      {slots.map(({ room, user }, i) => {
        const from = i * step,
          to = from + step,
          mid = from + step / 2;
        const below = Math.cos(mid) < -0.01;
        const arc = below
          ? `M${point(111, to)}A111 111 0 0 0 ${point(111, from)}`
          : `M${point(102, from)}A102 102 0 0 1 ${point(102, to)}`;
        const [x, y] = point(54, mid).split(" ");
        return (
          <g key={`${room}-${user?.id ?? i}`}>
            <path
              className={`wedge ${user?.color ?? "none"}`}
              style={tintOf(user)}
              d={`M${C} ${C}L${point(84, from)}A84 84 0 ${step > Math.PI ? 1 : 0} 1 ${point(84, to)}Z`}
            />
            <path
              className="spoke"
              d={`M${point(84, from)}L${point(127, from)}`}
            />
            <path id={`arc-${i}`} d={arc} fill="none" />
            <text className="room">
              <textPath href={`#arc-${i}`} startOffset="50%">
                {short(room)}
              </textPath>
            </text>
            <text
              className={`who ${user?.color ?? "none"}`}
              style={tintOf(user)}
              x={x}
              y={y}
            >
              {short(user?.name ?? "–")}
            </text>
          </g>
        );
      })}
      <circle cx={C} cy={C} r="9" className="hub" />
    </svg>
  );
}
