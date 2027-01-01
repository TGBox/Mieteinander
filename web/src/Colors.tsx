import { type CSSProperties, useRef, useState } from "react";
import {
  asAccent,
  asHighlight,
  asNightAccent,
  asSidebar,
  type Hex,
  textOn,
} from "../../shared/colors";
import { APPEARANCES, readAppearance, saveAppearance } from "./appearance";
import { type Color, COLORS, pb, type User } from "./api";
import { SAVED } from "./Toast";
import { Card } from "./ui";
import type { Run } from "./useWg";

const DEFAULT_ACCENT: Hex = "#0b5a5e";
const DEFAULT_HIGHLIGHT: Hex = "#ffd23f";
const OWN = "own";

const MORE: [Hex, string][] = [
  ["#1f7a3d", "Grün"],
  ["#2b7fc4", "Blau"],
  ["#d9487d", "Pink"],
  ["#e8c224", "Gelb"],
  ["#c9b6e4", "Flieder"],
  ["#5a5f66", "Grau"],
];
const THEMES: [string, Hex, Hex][] = [
  ["Petrol und Gelb", "", ""],
  ["Blau und Apricot", "#1f4e9c", "#ffb878"],
  ["Beere und Rosa", "#8a2459", "#f7b6cf"],
  ["Wald und Limette", "#23633a", "#cfe36a"],
  ["Violett und Mint", "#5a3d9e", "#9fe0c4"],
  ["Ziegel und Sand", "#96402a", "#f0d5a0"],
];

/** Colors of a person who chose their own. Otherwise the class name is enough. */
export const tintOf = (user: User | undefined): CSSProperties | undefined =>
  user?.tint
    ? ({ "--c": user.tint, "--t": textOn(user.tint) } as CSSProperties)
    : undefined;

/** What the color picker of a form saves */
export function readColor(form: FormData): { color: Color; tint: Hex } {
  const chosen = String(form.get("color"));
  const named = COLORS.find(([color]) => color === chosen)?.[0];
  if (named) return { color: named, tint: "" };
  const tint = chosen === OWN ? String(form.get("own")) : chosen;
  return { color: "petrol", tint: tint.toLowerCase() };
}

export function ColorPicker({ user }: { user?: User }) {
  const own = useRef<HTMLInputElement>(null);
  const tint = user?.tint ?? "";
  const isOwn = tint !== "" && !MORE.some(([hex]) => hex === tint);
  const chosen = isOwn ? OWN : tint || (user?.color ?? "petrol");
  const swatch = (value: string, label: string, style?: CSSProperties) => (
    <label key={value}>
      <input
        type="radio"
        name="color"
        value={value}
        defaultChecked={value === chosen}
        aria-label={label}
      />
      <span
        aria-hidden="true"
        className={`avatar ${style ? "" : value}`}
        style={style}
      />
    </label>
  );
  return (
    <fieldset className="colors">
      <legend>Deine Farbe</legend>
      {COLORS.map(([color, label]) => swatch(color, label))}
      {MORE.map(([hex, label]) =>
        swatch(hex, label, { "--c": hex } as CSSProperties),
      )}
      <div className="own-color">
        <label className="tick">
          <input
            ref={own}
            type="radio"
            name="color"
            value={OWN}
            defaultChecked={isOwn}
          />
          Eigene Farbe
        </label>
        <input
          type="color"
          name="own"
          aria-label="Eigene Farbe wählen"
          defaultValue={isOwn ? tint : "#7a9e3f"}
          onInput={() => {
            if (own.current) own.current.checked = true;
          }}
        />
      </div>
    </fieldset>
  );
}

/** Colors the whole app for the person who is signed in. */
export function applyTheme(user: Pick<User, "accent" | "highlight"> | null) {
  const { style } = document.documentElement;
  const set = (name: string, value: string) =>
    value ? style.setProperty(name, value) : style.removeProperty(name);
  const accent = user?.accent && asAccent(user.accent);
  set("--accent-day", accent || "");
  set("--accent-night", user?.accent ? asNightAccent(user.accent) : "");
  set("--sidebar", accent ? asSidebar(accent) : "");
  set("--highlight", user?.highlight ? asHighlight(user.highlight) : "");
}

function AppearanceChoice() {
  const [chosen, setChosen] = useState(readAppearance);
  return (
    <>
      <div className="choices" role="group" aria-label="Darstellung">
        {APPEARANCES.map(([id, label]) => (
          <button
            key={id}
            aria-pressed={id === chosen}
            onClick={() => {
              saveAppearance(id);
              setChosen(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="muted">
        Gilt für dieses Gerät. „Automatisch“ richtet sich nach dessen
        Einstellung.
      </p>
    </>
  );
}

export function ThemeOptions({ me, run }: { me: User; run: Run }) {
  const save = (accent: Hex, highlight: Hex) =>
    run(
      () => pb.collection("users").update(me.id, { accent, highlight }),
      SAVED,
    );
  const { accent, highlight } = me;
  return (
    <Card title="Farben der App">
      <AppearanceChoice />
      <p className="muted">
        Diese Farben siehst nur du, auf allen deinen Geräten.
      </p>
      <div className="themes">
        {THEMES.map(([label, main, second]) => (
          <button
            key={label}
            className="theme"
            aria-pressed={main === accent && second === highlight}
            onClick={() => save(main, second)}
          >
            <span
              aria-hidden="true"
              style={{
                background: `linear-gradient(90deg, ${main || DEFAULT_ACCENT} 50%, ${second || DEFAULT_HIGHLIGHT} 50%)`,
              }}
            />
            {label}
          </button>
        ))}
      </div>
      <form
        key={accent + highlight}
        className="divided"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const read = (name: string) => String(form.get(name)).toLowerCase();
          void save(read("accent"), read("highlight"));
        }}
      >
        <div className="pair">
          <label>
            Knöpfe und Links
            <input
              type="color"
              name="accent"
              defaultValue={accent || DEFAULT_ACCENT}
            />
          </label>
          <label>
            Hervorhebungen
            <input
              type="color"
              name="highlight"
              defaultValue={highlight || DEFAULT_HIGHLIGHT}
            />
          </label>
        </div>
        <button className="secondary fit">Eigene Farben übernehmen</button>
        <p className="muted">
          Ist eine Farbe zu hell oder zu dunkel, passt die App sie leicht an,
          damit alles lesbar bleibt.
        </p>
      </form>
    </Card>
  );
}
