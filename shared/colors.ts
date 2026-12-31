/** Always #rrggbb in lower case */
export type Hex = string;

export const INK: Hex = "#16232b";
export const WHITE: Hex = "#ffffff";
/** The background of the app, the darkest one that links stand on */
const GROUND: Hex = "#e9eef0";
/** What WCAG asks for normal text */
const ENOUGH = 4.5;
const STEPS = 50;

const channels = (hex: Hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(hex: Hex): number {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Hex, b: Hex): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

function mix(hex: Hex, target: Hex, share: number): Hex {
  const to = channels(target);
  return `#${channels(hex)
    .map((c, i) => Math.round(c + (to[i]! - c) * share))
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Moves a color towards the target until it is far enough from everything it has to stand out from. */
function adjust(hex: Hex, target: Hex, against: Hex): Hex {
  for (let i = 0; i <= STEPS; i++) {
    const next = mix(hex, target, i / STEPS);
    if (contrast(next, against) >= ENOUGH) return next;
  }
  return target;
}

/** The text color that is easier to read on this background */
export const textOn = (background: Hex): Hex =>
  contrast(background, WHITE) >= contrast(background, INK) ? WHITE : INK;

/** Dark enough for links and for buttons with white text */
export const asAccent = (hex: Hex): Hex => adjust(hex, "#000000", GROUND);

/** The lightest background of the dark appearance. "--surface" in styles.css */
export const NIGHT: Hex = "#1b262c";

/** For the dark appearance: bright enough for links and for buttons with dark text */
export const asNightAccent = (hex: Hex): Hex => adjust(hex, WHITE, NIGHT);

/** Bright enough for dark text */
export const asHighlight = (hex: Hex): Hex => adjust(hex, WHITE, INK);

/** The dark side bar in a shade of the accent color */
export const asSidebar = (accent: Hex): Hex => mix(accent, "#0c1317", 0.72);
