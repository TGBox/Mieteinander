import { type FormEvent, useState } from "react";
import { type Day, localToday } from "../../shared/dates";
import { formatEuro, parseEuro } from "../../shared/money";
import { type Category, Hint, messageOf, pb, type User } from "./api";
import { CATEGORIES } from "./Money";
import { shrink } from "./Photos";
import { announce, SAVED } from "./Toast";
import type { Run, Wg } from "./useWg";

const MAX_LINES = 60;
const MAX_PHOTOS = 3;
const TITLE_LENGTH = 120;
const SUPPLY_LENGTH = 80;

export type Line = {
  key: number;
  title: string;
  amount: string;
  /** For me and not for the household */
  own: boolean;
  /** Goes into the supplies */
  stock: boolean;
};

export const emptyLine = (own = false): Line => ({
  key: Math.random(),
  title: "",
  amount: "",
  own,
  stock: false,
});

/** PocketBase takes an ID from the client, so everything fits into one batch. */
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(15)), (n) =>
    (n % 36).toString(36),
  ).join("");

/** The same thing of the same owner. What belongs to others is never touched. */
export const findSupply = (wg: Wg, title: string, owner: string) =>
  wg.supplies.find(
    (s) => s.owner === owner && s.title.toLowerCase() === title.toLowerCase(),
  );

const sumOf = (lines: Line[]) =>
  lines.reduce((sum, l) => sum + (parseEuro(l.amount) ?? 0), 0);

function titleOf(lines: { title: string }[]): string {
  const title = `Einkauf: ${lines.map((l) => l.title).join(", ")}`;
  return title.length > TITLE_LENGTH
    ? `${title.slice(0, TITLE_LENGTH - 2)} …`
    : title;
}

/** A receipt line by line. Only what is for the household gets into its money. */
export function Receipt({
  wg,
  me,
  run,
  initial = [emptyLine()],
  onBatch,
  onDone,
  onCancel,
}: {
  wg: Wg;
  me: User;
  run: Run;
  initial?: Line[];
  /** Adds what has to be saved together with the receipt. "stocked" are supplies it has already dealt with. */
  onBatch?: (
    batch: ReturnType<typeof pb.createBatch>,
    stocked: Set<string>,
  ) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [lines, setLines] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const shared = lines.filter((l) => !l.own);
  const own = lines.filter((l) => l.own);
  const hasManager = !!wg.household[0]?.bank_manager;
  const change = (key: number, values: Partial<Line>) =>
    setLines((old) =>
      old.map((l) => (l.key === key ? { ...l, ...values } : l)),
    );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const bought_on = String(form.get("bought_on")) as Day;
    const files = form
      .getAll("photos")
      .filter((f): f is File => f instanceof File && f.size > 0);
    setError("");
    setBusy(true);
    try {
      const items = lines.map((l) => {
        const amount = parseEuro(l.amount);
        if (amount === null || amount <= 0)
          throw new Hint(`${l.title}: Bitte einen Betrag wie 2,49 eingeben.`);
        return { ...l, title: l.title.trim(), amount };
      });
      const photos = shared.length > 0 ? await shrink(files, MAX_PHOTOS) : [];
      const purchase = newId();
      const saved = await run(async () => {
        const batch = pb.createBatch();
        const common = items.filter((i) => !i.own);
        if (common.length > 0)
          batch.collection("purchases").create({
            id: purchase,
            title: titleOf(common),
            amount: common.reduce((sum, i) => sum + i.amount, 0),
            bought_on,
            category: form.get("category") as Category,
            status: form.has("ask") ? "requested" : "logged",
          });
        for (const item of items) {
          batch.collection("purchase_items").create({
            purchase: item.own ? "" : purchase,
            title: item.title,
            amount: item.amount,
            bought_on,
          });
        }
        const stocked = new Set<string>();
        for (const item of items) {
          const title = item.title.slice(0, SUPPLY_LENGTH);
          const owner = item.own ? me.id : "";
          const key = `${owner}:${title.toLowerCase()}`;
          if (!item.stock || stocked.has(key)) continue;
          stocked.add(key);
          const known = findSupply(wg, title, owner);
          const values = { keep: true, needed: false };
          if (known) {
            stocked.add(known.id);
            batch.collection("supplies").update(known.id, values);
          } else
            batch.collection("supplies").create({ title, owner, ...values });
        }
        onBatch?.(batch, stocked);
        await batch.send();
      });
      if (saved) {
        // Pictures cannot be part of the batch above
        const complete =
          photos.length === 0 ||
          (await run(() =>
            pb.collection("purchases").update(purchase, { "photos+": photos }),
          ));
        if (complete) announce(SAVED);
        onDone();
      }
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  }

  return (
    <form className="inset" onSubmit={save}>
      {lines.map((l, index) => (
        <fieldset className="receipt-line" key={l.key}>
          <legend className="hidden">Posten {index + 1}</legend>
          <div className="receipt-main">
            <label>
              Posten
              <input
                required
                maxLength={TITLE_LENGTH}
                value={l.title}
                placeholder="z. B. Milch"
                onChange={(e) => change(l.key, { title: e.target.value })}
              />
            </label>
            <label>
              Betrag
              <input
                required
                inputMode="decimal"
                value={l.amount}
                placeholder="2,49"
                onChange={(e) => change(l.key, { amount: e.target.value })}
              />
            </label>
          </div>
          <div className="choices" role="group" aria-label="Für wen?">
            <button
              type="button"
              aria-pressed={!l.own}
              onClick={() => change(l.key, { own: false })}
            >
              Für die WG
            </button>
            <button
              type="button"
              aria-pressed={l.own}
              onClick={() => change(l.key, { own: true })}
            >
              Für mich
            </button>
            <label className="tick">
              <input
                type="checkbox"
                checked={l.stock}
                onChange={(e) => change(l.key, { stock: e.target.checked })}
              />
              In den Vorrat
            </label>
            {lines.length > 1 && (
              <button
                type="button"
                className="link"
                aria-label={`Posten ${index + 1} entfernen`}
                onClick={() =>
                  setLines((old) => old.filter((o) => o.key !== l.key))
                }
              >
                Entfernen
              </button>
            )}
          </div>
        </fieldset>
      ))}
      {lines.length < MAX_LINES && (
        <button
          type="button"
          className="secondary fit"
          onClick={() =>
            // Usually the next one is for the same people
            setLines((old) => [...old, emptyLine(old.at(-1)?.own)])
          }
        >
          Weiterer Posten
        </button>
      )}
      <div className="totals" aria-live="polite">
        <span className="split">
          <span>Für die WG</span>
          <b className="money">{formatEuro(sumOf(shared))}</b>
        </span>
        <span className="split">
          <span>Für dich</span>
          <b className="money">{formatEuro(sumOf(own))}</b>
        </span>
      </div>
      <label>
        Gekauft am
        <input
          type="date"
          name="bought_on"
          required
          defaultValue={localToday()}
        />
      </label>
      {shared.length > 0 && (
        <>
          <label>
            Kategorie des WG-Teils
            <select name="category" defaultValue="food">
              {CATEGORIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {hasManager && (
            <label className="tick">
              <input type="checkbox" name="ask" defaultChecked />
              Geld für den WG-Teil vom WG-Konto anfragen
            </label>
          )}
          <label>
            Foto vom Kassenzettel (optional, sehen alle in der WG)
            <input
              className="upload"
              type="file"
              name="photos"
              accept="image/*"
              multiple
            />
          </label>
        </>
      )}
      {own.length > 0 && (
        <p className="muted">
          Was für dich ist, sieht mit Preis nur dein Konto und zählt nicht in
          die WG-Kasse. Was davon in den Vorrat kommt, sehen alle mit deinem
          Namen.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="buttons">
        <button className="primary" disabled={busy}>
          Eintragen
        </button>
        <button type="button" className="link" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}
