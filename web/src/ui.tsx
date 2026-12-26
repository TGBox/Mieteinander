import { type ReactNode, useState } from "react";
import { addDays, type Day } from "../../shared/dates";
import { type Color, COLORS, pb, type User } from "./api";

export function Avatar({
  user,
  size = "",
}: {
  user: User | undefined;
  size?: "" | "large" | "huge";
}) {
  const className = `avatar ${user?.color ?? "none"} ${size}`;
  if (user?.avatar)
    return (
      <img
        alt=""
        className={className}
        src={pb.files.getURL(
          user,
          user.avatar,
          size === "huge" ? {} : { thumb: "100x100" },
        )}
      />
    );
  return (
    <span aria-hidden="true" className={className}>
      {user ? user.name.slice(0, 1).toUpperCase() : "?"}
    </span>
  );
}

export function ColorPicker({ value = "petrol" }: { value?: Color }) {
  return (
    <fieldset className="colors">
      <legend>Deine Farbe</legend>
      {COLORS.map(([color, label]) => (
        <label key={color}>
          <input
            type="radio"
            name="color"
            value={color}
            defaultChecked={color === value}
            aria-label={label}
          />
          <span aria-hidden="true" className={`avatar ${color}`} />
        </label>
      ))}
    </fieldset>
  );
}

/** Asks once more before something is gone for good. */
export function DeleteButton({
  what,
  label = "Löschen",
  onDelete,
}: {
  what: string;
  label?: string;
  onDelete: () => unknown;
}) {
  const [sure, setSure] = useState(false);
  return (
    <button
      type="button"
      className={`link ${sure ? "danger" : ""}`}
      aria-label={sure ? `${what} wirklich löschen` : `${what} löschen`}
      onClick={() => (sure ? onDelete() : setSure(true))}
      onBlur={() => setSure(false)}
    >
      {sure ? "Wirklich löschen?" : label}
    </button>
  );
}

export function Check({
  done,
  label,
  onChange,
}: {
  done: boolean;
  label: string;
  onChange: (done: boolean) => Promise<boolean>;
}) {
  // Toggle immediately and only revert if the server rejects the change.
  const [pending, setPending] = useState<boolean | null>(null);
  const shown = pending ?? done;
  async function change(next: boolean) {
    setPending(next);
    await onChange(next);
    setPending(null);
  }
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={shown}
        aria-label={label}
        onChange={(e) => void change(e.target.checked)}
      />
      <span aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 16 16">
          <path d="M3 8.5l3.2 3.2L13 5" />
        </svg>
      </span>
    </label>
  );
}

export function Card({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section className={`card ${wide ? "wide" : ""}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("de-DE", {
    ...options,
    timeZone: "UTC",
  });

export const shortDay = (day: Day) =>
  format(day, { day: "numeric", month: "short" });
export const weekday = (day: Day) =>
  format(day, { weekday: "short", day: "numeric", month: "short" });
export const fullDay = (day: Day) =>
  format(day, { day: "numeric", month: "long", year: "numeric" });
export const monthName = (day: Day) =>
  format(day, { month: "long", year: "numeric" });
export const longDay = (day: Day) =>
  format(day, { weekday: "long", day: "numeric", month: "long" });
export const weekRange = (monday: Day) =>
  `${shortDay(monday)} bis ${shortDay(addDays(monday, 6))}`;

export function when(timestamp: string): string {
  const date = new Date(timestamp);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}
