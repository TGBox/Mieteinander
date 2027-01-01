import { type ChangeEvent, useEffect, useState } from "react";
import { DIETS, HABITS } from "../../shared/food";
import { type Kind, KINDS } from "../../shared/notices";
import { Cards } from "./Cards";
import { messageOf, pb, type User } from "./api";
import { ColorPicker, readColor, ThemeOptions } from "./Colors";
import { type Field, RecordForm } from "./forms";
import { toPortrait } from "./image";
import {
  disablePush,
  enablePush,
  isPushOn,
  pushProblem,
  signOut,
} from "./push";
import { SAVED } from "./Toast";
import { Avatar, Card } from "./ui";
import { ChangePassword } from "./Passwords";
import type { Run, Wg } from "./useWg";

const PERSONAL: Field[] = [
  { name: "phone", label: "Handynummer", type: "tel", max: 40 },
  { name: "birthday", label: "Geburtstag", type: "date" },
  { name: "emergency_name", label: "Notfallkontakt: Name", max: 80 },
  {
    name: "emergency_phone",
    label: "Notfallkontakt: Nummer",
    type: "tel",
    max: 40,
  },
  {
    name: "about",
    label: "Was die anderen wissen sollten",
    type: "area",
    max: 500,
    placeholder: "z. B. Arbeitszeiten, Autokennzeichen",
  },
];
const HABIT_FIELDS: Field[] = [
  {
    name: "diets",
    label: "So esse ich, oder das vertrage ich nicht",
    type: "many",
    options: DIETS,
  },
  {
    name: "diet_note",
    label: "Weitere Allergien oder Einschränkungen",
    max: 200,
    placeholder: "z. B. keine Pilze, Allergie gegen Erdbeeren",
  },
  {
    name: "smokes",
    label: "Rauchst du?",
    type: "choice",
    options: HABITS,
  },
  {
    name: "drinks",
    label: "Trinkst du Alkohol?",
    type: "choice",
    options: HABITS,
  },
];

function Profile({ me, run }: { me: User; run: Run }) {
  const update = (values: Record<string, unknown> | FormData) =>
    run(() => pb.collection("users").update(me.id, values), SAVED);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    await run(async () => {
      const values = new FormData();
      values.set("avatar", await toPortrait(file), "profil.jpg");
      await pb.collection("users").update(me.id, values);
    }, SAVED);
    input.value = "";
  }

  return (
    <Card title="Profil">
      <div className="row">
        <Avatar user={me} size="huge" />
        <div className="buttons stack">
          <label className="secondary file">
            {me.avatar ? "Anderes Bild" : "Bild hochladen"}
            <input type="file" accept="image/*" onChange={choose} />
          </label>
          {me.avatar && (
            <button className="link" onClick={() => update({ avatar: null })}>
              Bild entfernen
            </button>
          )}
        </div>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void update({
            name: String(form.get("name")).trim(),
            ...readColor(form),
          });
        }}
      >
        <label>
          Name
          <input name="name" required maxLength={40} defaultValue={me.name} />
        </label>
        <ColorPicker key={me.color + me.tint} user={me} />
        <button className="primary">Speichern</button>
      </form>
    </Card>
  );
}

function ThisDevice({ me }: { me: User }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const problem = pushProblem();

  useEffect(() => {
    isPushOn().then(setOn, () => setOn(false));
  }, []);

  async function attempt(action: () => Promise<string>) {
    setMessage("");
    try {
      setMessage(await action());
    } catch (e) {
      setMessage(messageOf(e));
    }
    setOn(await isPushOn().catch(() => false));
  }

  return (
    <div className="inset">
      <b>Dieses Gerät</b>
      {problem ? (
        <p className="muted">{problem}</p>
      ) : (
        <div className="buttons">
          <button
            className={on ? "secondary" : "primary"}
            disabled={on === null}
            onClick={() =>
              attempt(async () => {
                await (on ? disablePush() : enablePush(me.id));
                return on
                  ? "Dieses Gerät bekommt keine Benachrichtigungen mehr."
                  : "Dieses Gerät bekommt jetzt Benachrichtigungen.";
              })
            }
          >
            {on ? "Ausschalten" : "Benachrichtigungen erlauben"}
          </button>
          {on && (
            <button
              className="link"
              onClick={() =>
                attempt(async () => {
                  const { sent } = await pb.send<{ sent: number }>(
                    "/api/wg/push-test",
                    { method: "POST" },
                  );
                  return sent > 0
                    ? "Der Test ist unterwegs."
                    : "Der Test kam nicht an. Schalte das Gerät einmal aus und wieder ein.";
                })
              }
            >
              Testen
            </button>
          )}
        </div>
      )}
      <p role="status" className="muted">
        {message}
      </p>
    </div>
  );
}

const DEFAULTS = {
  paused: false,
  off: [] as Kind[],
  remind_hour: 18,
  quiet_from: 0,
  quiet_until: 0,
};
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function HourSelect({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (hour: number) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h} Uhr
          </option>
        ))}
      </select>
    </label>
  );
}

/** One line per topic. The single kinds only show up when asked for. */
function NoticeGroup({
  group,
  off,
  disabled,
  onChange,
}: {
  group: string;
  off: Kind[];
  disabled: boolean;
  onChange: (off: Kind[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const kinds = KINDS.filter((k) => k.group === group);
  const on = kinds.filter((k) => !off.includes(k.kind)).length;
  const others = off.filter((kind) => !kinds.some((k) => k.kind === kind));
  return (
    <div className={`notice-group ${open ? "open" : ""}`}>
      <div className="row">
        <label className="tick grow">
          <input
            type="checkbox"
            ref={(input) => {
              if (input) input.indeterminate = on > 0 && on < kinds.length;
            }}
            checked={on === kinds.length}
            disabled={disabled}
            onChange={() =>
              onChange(
                on === kinds.length
                  ? [...others, ...kinds.map((k) => k.kind)]
                  : others,
              )
            }
          />
          {group}
        </label>
        <button
          className="link"
          aria-expanded={open}
          aria-label={`${group} einzeln einstellen, ${on} von ${kinds.length} an`}
          onClick={() => setOpen(!open)}
        >
          {on} von {kinds.length}
        </button>
      </div>
      {open && (
        <div className="ticks">
          {kinds.map(({ kind, label }) => (
            <label className="tick" key={kind}>
              <input
                type="checkbox"
                checked={!off.includes(kind)}
                disabled={disabled}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? off.filter((k) => k !== kind)
                      : [...off, kind],
                  )
                }
              />
              {label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function NoticeOptions({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [busy, setBusy] = useState(false);
  const saved = wg.noticeSettings[0];
  const { paused, off, remind_hour, quiet_from, quiet_until } =
    saved ?? DEFAULTS;
  const quiet = quiet_from !== quiet_until;
  const groups = [...new Set(KINDS.map((k) => k.group))];

  async function change(values: Partial<typeof DEFAULTS>) {
    setBusy(true);
    const settings = pb.collection("notice_settings");
    await run(() =>
      saved
        ? settings.update(saved.id, values)
        : settings.create({ user: me.id, ...DEFAULTS, ...values }),
    );
    setBusy(false);
  }

  return (
    <Card title="Benachrichtigungen">
      <label className="tick strong">
        <input
          type="checkbox"
          checked={!paused}
          disabled={busy}
          onChange={(e) => change({ paused: !e.target.checked })}
        />
        Die App darf mich benachrichtigen
      </label>
      {!paused && (
        <>
          <ThisDevice me={me} />
          <div className="notice-groups">
            {groups.map((group) => (
              <NoticeGroup
                key={group}
                group={group}
                off={off}
                disabled={busy}
                onChange={(next) => change({ off: next })}
              />
            ))}
          </div>
          <HourSelect
            label="Erinnerungen kommen ab"
            value={remind_hour}
            disabled={busy}
            onChange={(hour) => change({ remind_hour: hour })}
          />
          <p className="muted">
            An die Müllabfuhr erinnert die App am Abend vorher.
          </p>
          <label className="tick">
            <input
              type="checkbox"
              checked={quiet}
              disabled={busy}
              onChange={(e) =>
                change(
                  e.target.checked
                    ? { quiet_from: 22, quiet_until: 7 }
                    : { quiet_from: 0, quiet_until: 0 },
                )
              }
            />
            Ruhezeit einhalten
          </label>
          {quiet && (
            <div className="pair">
              <HourSelect
                label="Ruhe von"
                value={quiet_from}
                disabled={busy}
                onChange={(hour) => change({ quiet_from: hour })}
              />
              <HourSelect
                label="bis"
                value={quiet_until}
                disabled={busy}
                onChange={(hour) => change({ quiet_until: hour })}
              />
            </div>
          )}
        </>
      )}
    </Card>
  );
}

/** Saving one form must not reset what was typed into another one */
const keyOf = (fields: Field[], me: User) =>
  JSON.stringify(fields.map((f) => me[f.name]));

export function Account({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  return (
    <Cards>
      <Profile me={me} run={run} />
      <ThemeOptions me={me} run={run} />
      <NoticeOptions wg={wg} me={me} run={run} />
      <Card title="Für die WG">
        <p className="muted">
          Alles hier ist freiwillig. Deine Mitbewohner sehen es unter „Infos“.
        </p>
        <RecordForm
          key={keyOf(PERSONAL, me)}
          className=""
          fields={PERSONAL}
          initial={me}
          keep
          onSave={(values) =>
            run(() => pb.collection("users").update(me.id, values))
          }
        />
      </Card>
      <Card title="Essen und Gewohnheiten">
        <p className="muted">
          Alles hier ist freiwillig. Deine Mitbewohner sehen es unter „Infos“,
          beim „Mitessen“ sehen sie, was du isst.
        </p>
        <RecordForm
          key={keyOf(HABIT_FIELDS, me)}
          className=""
          fields={HABIT_FIELDS}
          initial={me}
          keep
          onSave={(values) =>
            run(() => pb.collection("users").update(me.id, values))
          }
        />
      </Card>
      <ChangePassword me={me} />
      <Card title="Anmeldung">
        <p className="muted">Angemeldet als {me.email}</p>
        <button className="secondary" onClick={() => void signOut()}>
          Abmelden
        </button>
      </Card>
    </Cards>
  );
}
