import { type FormEvent, type ReactNode, useState } from "react";
import type { RecordModel } from "pocketbase";
import { parseReading } from "../../shared/meters";
import { formatEuro, hasShares, parseEuro } from "../../shared/money";
import { messageOf, pb, type User } from "./api";
import { shrink } from "./Photos";
import { announce, SAVED } from "./Toast";
import { Card, DeleteButton } from "./ui";
import type { Run } from "./useWg";

type Values = Record<string, unknown>;
export type Field = {
  name: string;
  label: string;
  type?:
    | "text"
    | "tel"
    | "email"
    | "url"
    | "date"
    | "time"
    | "area"
    | "euro"
    | "number"
    | "check"
    | "people"
    | "many"
    | "user"
    | "pick"
    | "choice"
    | "photos"
    | "shares";
  required?: boolean;
  /** Characters, or the number of pictures */
  max?: number;
  placeholder?: string;
  /** Value and label. "pick" saves numbers, "choice" and "many" save text. */
  options?: readonly (readonly [number | string, string])[];
  /** "people": nobody ticked means nobody. Otherwise it means everyone. */
  exact?: boolean;
  /** What "user" shows if nobody is chosen */
  empty?: string;
};

const euroInput = (cents: unknown) =>
  typeof cents === "number" && cents ? formatEuro(cents).replace(" €", "") : "";

const OWN = "own";

/** Equal parts for the ticked people, or an amount for each. Saves "people" and "shares". */
function SharesInput({ initial, users }: { initial: Values; users: User[] }) {
  const shares = (initial.shares ?? {}) as Record<string, number>;
  const [own, setOwn] = useState(hasShares({ shares }));
  return (
    <>
      <label>
        Aufteilung
        <select
          name="shares"
          value={own ? OWN : ""}
          onChange={(e) => setOwn(e.target.value === OWN)}
        >
          <option value="">Zu gleichen Teilen</option>
          <option value={OWN}>Jede Person hat ihren eigenen Betrag</option>
        </select>
      </label>
      {own ? (
        users.map((u) => (
          <label key={u.id}>
            Anteil von {u.name}
            <input
              name={`share-${u.id}`}
              inputMode="decimal"
              placeholder="z. B. 350"
              defaultValue={euroInput(shares[u.id])}
            />
          </label>
        ))
      ) : (
        <Input
          field={{ name: "people", label: "Wer zahlt mit?", type: "people" }}
          initial={initial}
          users={users}
        />
      )}
    </>
  );
}

function readShares(form: FormData, users: User[], amount: number) {
  const shares: Record<string, number> = {};
  for (const user of users) {
    const text = String(form.get(`share-${user.id}`) ?? "").trim();
    const cents = text ? parseEuro(text) : 0;
    if (cents === null || cents < 0)
      return `${user.name}: Bitte einen Betrag wie 350,50 eingeben.`;
    if (cents > 0) shares[user.id] = cents;
  }
  const sum = Object.values(shares).reduce((a, b) => a + b, 0);
  return sum === amount
    ? shares
    : `Die Anteile ergeben zusammen ${formatEuro(sum)}, es müssen aber ${formatEuro(amount)} sein.`;
}

function Input({
  field,
  initial,
  users,
}: {
  field: Field;
  initial: Values;
  users: User[];
}) {
  const value = initial[field.name];
  const { name, label, required, placeholder, max, type = "text" } = field;
  if (type === "shares") return <SharesInput initial={initial} users={users} />;
  if (type === "check")
    return (
      <label className="tick">
        <input type="checkbox" name={name} defaultChecked={value === true} />
        {label}
      </label>
    );
  if (type === "people") {
    const chosen = Array.isArray(value) ? value : [];
    return (
      <fieldset className="ticks">
        <legend>{label}</legend>
        {users.map((u) => (
          <label className="tick" key={u.id}>
            <input
              type="checkbox"
              name={name}
              value={u.id}
              defaultChecked={
                (chosen.length === 0 && !field.exact) || chosen.includes(u.id)
              }
            />
            {u.name}
          </label>
        ))}
      </fieldset>
    );
  }
  if (type === "many")
    return (
      <fieldset className="ticks">
        <legend>{label}</legend>
        {field.options!.map(([v, text]) => (
          <label className="tick" key={v}>
            <input
              type="checkbox"
              name={name}
              value={v}
              defaultChecked={Array.isArray(value) && value.includes(v)}
            />
            {text}
          </label>
        ))}
      </fieldset>
    );
  if (type === "photos")
    return (
      <label>
        {label}
        <input
          className="upload"
          type="file"
          name={name}
          accept="image/*"
          multiple
        />
      </label>
    );
  const common = { name, required, placeholder, maxLength: max };
  return (
    <label>
      {label}
      {type === "area" ? (
        <textarea {...common} rows={3} defaultValue={String(value ?? "")} />
      ) : type === "pick" || type === "choice" ? (
        <select name={name} defaultValue={String(value ?? "")}>
          {field.options!.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
      ) : type === "user" ? (
        <select
          name={name}
          required={required}
          defaultValue={String(value ?? "")}
        >
          <option value="">{field.empty ?? "Niemand aus der WG"}</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      ) : type === "number" ? (
        <input {...common} inputMode="decimal" />
      ) : type === "euro" ? (
        <input
          {...common}
          inputMode="decimal"
          placeholder={placeholder ?? "z. B. 12,50"}
          defaultValue={euroInput(value)}
        />
      ) : (
        <input {...common} type={type} defaultValue={String(value ?? "")} />
      )}
    </label>
  );
}

/** Reads the form. Returns a message instead if an amount cannot be understood. */
function read(form: FormData, fields: Field[], users: User[]): Values | string {
  const values: Values = {};
  for (const { name, type, label, required, exact } of fields) {
    const text = String(form.get(name) ?? "").trim();
    if (type === "photos")
      // Browsers send an empty file if nothing was chosen
      values[name] = form
        .getAll(name)
        .filter((file) => file instanceof File && file.size > 0);
    else if (type === "check") values[name] = form.has(name);
    else if (type === "many") values[name] = form.getAll(name);
    else if (type === "shares") {
      const own = form.get(name) === OWN;
      const shares = own
        ? readShares(form, users, values.amount as number)
        : {};
      if (typeof shares === "string") return shares;
      const people = own ? [] : form.getAll("people");
      values.shares = shares;
      values.people = people.length === users.length ? [] : people;
    } else if (type === "pick") values[name] = Number(text);
    else if (type === "people") {
      const people = form.getAll(name);
      // Empty means everyone, so that people who move in later are included
      values[name] = people.length === users.length && !exact ? [] : people;
    } else if (type === "euro") {
      const cents = text ? parseEuro(text) : 0;
      if (cents === null || (required && cents <= 0) || cents < 0)
        return `${label}: Bitte einen Betrag wie 12,50 eingeben.`;
      values[name] = cents;
    } else if (type === "number") {
      const number = parseReading(text);
      if (number === null)
        return `${label}: Bitte eine Zahl wie 1234,5 eingeben.`;
      values[name] = number;
    } else values[name] = text;
  }
  return values;
}

/** What was typed, to notice whether somebody went on typing */
const textOf = (form: HTMLFormElement) =>
  JSON.stringify(
    [...new FormData(form)].map(([name, value]) => [
      name,
      value instanceof File ? value.name : value,
    ]),
  );

export function RecordForm({
  fields,
  initial = {},
  users = [],
  submit = "Speichern",
  className = "inset",
  keep = false,
  message = SAVED,
  onSave,
  onCancel,
}: {
  fields: Field[];
  initial?: Values;
  users?: User[];
  submit?: string;
  className?: string;
  /** Leaves what was typed in place, for settings that stay on the page */
  keep?: boolean;
  /** Confirms that it worked */
  message?: string;
  onSave: (values: Values) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const sent = textOf(form);
    const values = read(new FormData(form), fields, users);
    if (typeof values === "string") return setError(values);
    setError("");
    setBusy(true);
    try {
      for (const { name, type, max } of fields)
        if (type === "photos")
          values[name] = await shrink(values[name] as File[], max!);
    } catch (e) {
      setBusy(false);
      return setError(messageOf(e));
    }
    const saved = await onSave(values);
    setBusy(false);
    if (!saved) return;
    announce(message);
    // The next entry may already be half typed by the time this one is saved
    if (!keep && textOf(form) === sent) form.reset();
  }
  return (
    <form className={`fields ${className}`} onSubmit={save}>
      {fields.map((field) => (
        <Input key={field.name} field={field} initial={initial} users={users} />
      ))}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="buttons">
        <button className="primary" disabled={busy}>
          {submit}
        </button>
        {onCancel && (
          <button type="button" className="link" onClick={onCancel}>
            Abbrechen
          </button>
        )}
      </div>
    </form>
  );
}

/** A card whose entries can be added, changed and deleted by everyone. */
export function RecordCard<T extends RecordModel>({
  title,
  collection,
  rows,
  fields,
  editFields,
  defaults,
  users,
  run,
  nameOf,
  render,
  add,
  empty,
  children,
}: {
  title: string;
  collection: string;
  rows: T[];
  fields: Field[];
  /** If an existing entry has other fields than a new one */
  editFields?: (row: T) => Field[];
  defaults?: Values;
  users?: User[];
  run: Run;
  nameOf: (row: T) => string;
  render: (row: T) => ReactNode;
  add: string;
  empty: string;
  children?: ReactNode;
}) {
  const [editing, setEditing] = useState("");
  const close = () => setEditing("");
  const save = (id: string) => async (values: Values) => {
    const saved = await run(() =>
      id === "new"
        ? pb.collection(collection).create(values)
        : pb.collection(collection).update(id, values),
    );
    if (saved) close();
    return saved;
  };
  return (
    <Card title={title}>
      {rows.length === 0 && <p className="muted">{empty}</p>}
      {rows.length > 0 && (
        <div className="entries">
          {" "}
          {rows.map((row) =>
            editing === row.id ? (
              <div key={row.id}>
                <RecordForm
                  fields={editFields?.(row) ?? fields}
                  initial={row}
                  users={users}
                  onSave={save(row.id)}
                  onCancel={close}
                />
                <DeleteButton
                  what={nameOf(row)}
                  onDelete={() =>
                    run(() => pb.collection(collection).delete(row.id))
                  }
                />
              </div>
            ) : (
              <div className="row" key={row.id}>
                {render(row)}
                <button
                  className="link"
                  aria-label={`${nameOf(row)} ändern`}
                  onClick={() => setEditing(row.id)}
                >
                  Ändern
                </button>
              </div>
            ),
          )}
        </div>
      )}
      {children}
      {editing === "new" ? (
        <RecordForm
          fields={fields}
          initial={defaults}
          users={users}
          onSave={save("new")}
          onCancel={close}
        />
      ) : (
        <button className="secondary" onClick={() => setEditing("new")}>
          {add}
        </button>
      )}
    </Card>
  );
}
