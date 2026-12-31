/** Light or dark. Kept on this device, so a phone can differ from a computer. */
export const APPEARANCES = [
  ["auto", "Automatisch"],
  ["light", "Hell"],
  ["dark", "Dunkel"],
] as const;
export type Appearance = (typeof APPEARANCES)[number][0];

// index.html reads the same key before anything is drawn
const KEY = "appearance";
const device = window.matchMedia("(prefers-color-scheme: dark)");

export const readAppearance = (): Appearance =>
  APPEARANCES.find(([id]) => id === localStorage.getItem(KEY))?.[0] ?? "auto";

function apply() {
  const chosen = readAppearance();
  const dark = chosen === "auto" ? device.matches : chosen === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export function saveAppearance(chosen: Appearance) {
  localStorage.setItem(KEY, chosen);
  apply();
}

/** Follows the device and the other open tabs. */
export function watchAppearance() {
  apply();
  device.addEventListener("change", apply);
  window.addEventListener("storage", apply);
}
