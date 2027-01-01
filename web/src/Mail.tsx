import { useState } from "react";
import { localToday } from "../../shared/dates";
import { Cards } from "./Cards";
import { type MailItem, pb, type User } from "./api";
import { type Field, RecordForm } from "./forms";
import { AddPhotos, PhotoList } from "./Photos";
import { Avatar, Card, DeleteButton, longDay, shortDay, when } from "./ui";
import type { Run, Wg } from "./useWg";

const MAX_PHOTOS = 4;
const SHOWN_COLLECTED = 5;

const NOTE: Field = {
  name: "note",
  label: "Notiz (optional)",
  type: "area",
  max: 500,
  placeholder: "z. B. liegt auf der Kommode",
};
const PHOTOS: Field = {
  name: "photos",
  label: "Fotos (optional)",
  type: "photos",
  max: MAX_PHOTOS,
};
const EXPECTED: Field[] = [
  {
    name: "title",
    label: "Was kommt? (optional)",
    max: 100,
    placeholder: "z. B. Schuhe, DHL",
  },
  { name: "day", label: "Wann?", type: "date", required: true },
  { name: "time_from", label: "Frühestens (optional)", type: "time" },
  { name: "time_until", label: "Spätestens (optional)", type: "time" },
  NOTE,
];
const ARRIVED: Field[] = [
  {
    name: "kind",
    label: "Was ist da?",
    type: "choice",
    options: [
      ["letter", "Brief"],
      ["parcel", "Paket"],
    ],
  },
  {
    name: "user",
    label: "Für wen?",
    type: "user",
    required: true,
    empty: "Bitte auswählen",
  },
  {
    name: "title",
    label: "Von wem oder was? (optional)",
    max: 100,
    placeholder: "z. B. Krankenkasse",
  },
  NOTE,
  PHOTOS,
];

type Props = { wg: Wg; me: User; run: Run };

const kindOf = (item: MailItem) => (item.kind === "letter" ? "Brief" : "Paket");

export function deliveryTime({ time_from, time_until }: MailItem): string {
  if (time_from && time_until) return `${time_from} bis ${time_until} Uhr`;
  if (time_from) return `ab ${time_from} Uhr`;
  return time_until ? `bis ${time_until} Uhr` : "";
}

/** Whether somebody has already emptied the letterbox today */
function Letterbox({ wg, me, run }: Props) {
  const today = localToday();
  const check = wg.mailChecks.find((c) => c.day === today);
  const last = wg.mailChecks.find((c) => c.day < today);
  const name = (id: string) =>
    wg.users.find((u) => u.id === id)?.name ?? "Unbekannt";
  return (
    <div className="letterbox">
      <div className="row">
        <b className="grow">Briefkasten</b>
        <span className={`chip ${check ? "good" : ""}`}>
          {check ? "Heute geleert" : "Heute noch nicht geleert"}
        </span>
      </div>
      {(check || last) && (
        <small>
          {check
            ? `Von ${name(check.user)} um ${when(check.created)} Uhr`
            : `Zuletzt am ${shortDay(last!.day)} von ${name(last!.user)}`}
        </small>
      )}
      {!check ? (
        <button
          className="primary fit"
          onClick={() => run(() => pb.collection("mail_checks").create({}))}
        >
          Habe ich geleert
        </button>
      ) : (
        check.user === me.id && (
          <button
            className="link fit"
            aria-label="Leeren des Briefkastens zurücknehmen"
            onClick={() =>
              run(() => pb.collection("mail_checks").delete(check.id))
            }
          >
            Zurücknehmen
          </button>
        )
      )}
    </div>
  );
}

function Expected({ item, wg, me, run }: Props & { item: MailItem }) {
  const [arriving, setArriving] = useState(false);
  const recipient = wg.users.find((u) => u.id === item.user);
  const home = wg.users.filter((u) => item.home.includes(u.id));
  const amHome = item.home.includes(me.id);
  const mine = item.user === me.id;
  const update = (values: Record<string, unknown>) =>
    run(() => pb.collection("mail_items").update(item.id, values));
  return (
    <div className="row top">
      <Avatar user={recipient} />
      <div className="grow gap">
        <b>{item.title || "Paket"}</b>
        <small className={item.day < localToday() ? "late" : ""}>
          Für {mine ? "dich" : recipient?.name}, {longDay(item.day)}
          {deliveryTime(item) && `, ${deliveryTime(item)}`}
        </small>
        {item.note && <small className="lines">{item.note}</small>}
        <small>
          {home.length > 0
            ? `Zuhause: ${home.map((u) => u.name).join(", ")}`
            : "Noch hat niemand zugesagt, zuhause zu sein."}
        </small>
        {arriving ? (
          <RecordForm
            fields={[NOTE, PHOTOS]}
            initial={{ note: item.note }}
            submit="Ist angekommen"
            onCancel={() => setArriving(false)}
            onSave={({ note, photos }) =>
              update({ note, "photos+": photos, state: "waiting" })
            }
          />
        ) : (
          <div className="buttons">
            <button className="primary" onClick={() => setArriving(true)}>
              Ist angekommen
            </button>
            <button
              className="secondary"
              onClick={() => update({ [amHome ? "home-" : "home+"]: me.id })}
            >
              {amHome ? "Doch nicht zuhause" : "Ich bin zuhause"}
            </button>
            {(mine || item.created_by === me.id) && (
              <DeleteButton
                what={item.title || "Paket"}
                onDelete={() =>
                  run(() => pb.collection("mail_items").delete(item.id))
                }
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Arrived({ item, wg, me, run }: Props & { item: MailItem }) {
  const recipient = wg.users.find((u) => u.id === item.user);
  const finder = wg.users.find((u) => u.id === item.arrived_by);
  const mine = item.user === me.id || item.created_by === me.id;
  const collected = item.state === "collected";
  const name = `${kindOf(item)}${item.title ? `: ${item.title}` : ""}`;
  const update = (values: Record<string, unknown>) =>
    run(() => pb.collection("mail_items").update(item.id, values));
  return (
    <div className="row top">
      <Avatar user={recipient} />
      <div className="grow gap">
        <b className={collected ? "struck" : ""}>{name}</b>
        <small>
          Für {item.user === me.id ? "dich" : recipient?.name}, seit{" "}
          {shortDay(item.arrived_on || item.day)}
          {finder && `, eingetragen von ${finder.name}`}
        </small>
        {item.note && <small className="lines">{item.note}</small>}
        <PhotoList
          record={item}
          title={name}
          onDelete={
            mine ? (photo) => update({ "photos-": [photo] }) : undefined
          }
        />
        <div className="buttons">
          {mine && (
            <button
              className={collected ? "link" : "primary"}
              onClick={() =>
                update({ state: collected ? "waiting" : "collected" })
              }
            >
              {collected ? "Liegt doch noch da" : "Abgeholt"}
            </button>
          )}
          {!collected && <AddPhotos record={item} max={MAX_PHOTOS} run={run} />}
          {mine && (
            <DeleteButton
              what={name}
              onDelete={() =>
                run(() => pb.collection("mail_items").delete(item.id))
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** For the start page: the letterbox and what waits for me */
export function MailCard({ wg, me, run }: Props) {
  const mine = wg.mail.filter((m) => m.user === me.id && m.state === "waiting");
  const today = localToday();
  const parcels = wg.mail.filter(
    (m) => m.state === "expected" && m.day <= today,
  );
  return (
    <Card title="Post">
      <Letterbox wg={wg} me={me} run={run} />
      {mine.map((m) => (
        <a className="notice unread" key={m.id} href="#post">
          <span className="grow">
            <b>
              {kindOf(m)} für dich{m.title && `: ${m.title}`}
            </b>
            <small>Seit {shortDay(m.arrived_on || m.day)}</small>
          </span>
        </a>
      ))}
      {parcels.map((m) => (
        <a className="notice" key={m.id} href="#post">
          <span className="grow">
            <b>
              Paket für{" "}
              {m.user === me.id
                ? "dich"
                : wg.users.find((u) => u.id === m.user)?.name}
            </b>
            <small>
              {[
                m.day === today ? "heute" : `seit ${shortDay(m.day)} erwartet`,
                deliveryTime(m),
              ]
                .filter(Boolean)
                .join(", ")}
            </small>
          </span>
        </a>
      ))}
      <a href="#post">Post und Pakete</a>
    </Card>
  );
}

export function Mail({ wg, me, run }: Props) {
  const [adding, setAdding] = useState<"" | "expected" | "waiting">("");
  const expected = wg.mail
    .filter((m) => m.state === "expected")
    .sort((a, b) => a.day.localeCompare(b.day));
  const waiting = wg.mail.filter((m) => m.state === "waiting");
  const sorted = [
    ...waiting.filter((m) => m.user === me.id),
    ...waiting.filter((m) => m.user !== me.id),
  ];
  const collected = wg.mail
    .filter((m) => m.state === "collected")
    .slice(0, SHOWN_COLLECTED);
  const create = async (values: Record<string, unknown>) => {
    const saved = await run(() =>
      pb.collection("mail_items").create({ ...values, state: adding }),
    );
    if (saved) setAdding("");
    return saved;
  };
  return (
    <Cards>
      <Card title="Heute">
        <Letterbox wg={wg} me={me} run={run} />
      </Card>
      <Card title="Liegt bereit">
        {sorted.length === 0 && (
          <p className="muted">Gerade wartet keine Post auf jemanden.</p>
        )}
        {sorted.map((m) => (
          <Arrived key={m.id} item={m} wg={wg} me={me} run={run} />
        ))}
        {adding === "waiting" ? (
          <RecordForm
            fields={ARRIVED}
            users={wg.users}
            submit="Eintragen"
            onSave={create}
            onCancel={() => setAdding("")}
          />
        ) : (
          <button className="secondary" onClick={() => setAdding("waiting")}>
            Brief oder Paket eintragen
          </button>
        )}
      </Card>
      <Card title="Erwartete Pakete">
        {expected.length === 0 && (
          <p className="muted">
            Kündige dein Paket an, dann können die anderen sagen, ob sie zuhause
            sind.
          </p>
        )}
        {expected.map((m) => (
          <Expected key={m.id} item={m} wg={wg} me={me} run={run} />
        ))}
        {adding === "expected" ? (
          <RecordForm
            fields={EXPECTED}
            initial={{ day: localToday() }}
            submit="Ankündigen"
            onSave={(values) =>
              create({ ...values, kind: "parcel", user: me.id })
            }
            onCancel={() => setAdding("")}
          />
        ) : (
          <button className="secondary" onClick={() => setAdding("expected")}>
            Ich erwarte ein Paket
          </button>
        )}
      </Card>
      {collected.length > 0 && (
        <Card title="Zuletzt abgeholt">
          {collected.map((m) => (
            <Arrived key={m.id} item={m} wg={wg} me={me} run={run} />
          ))}
        </Card>
      )}
    </Cards>
  );
}
