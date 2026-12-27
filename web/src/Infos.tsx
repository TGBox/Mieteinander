import { localToday } from "../../shared/dates";
import { formatEuro, shareOf } from "../../shared/money";
import { concerns, nextDue } from "../../shared/payments";
import { type PaymentRecord, pb, type User } from "./api";
import { type Field, RecordCard } from "./forms";
import { Address, Wifi } from "./Household";
import { GuestAccess } from "./Guest";
import { Avatar, Card, Check, fullDay, shortDay } from "./ui";
import type { Run, Wg } from "./useWg";
import { Waste } from "./Waste";

export const Phone = ({ number }: { number: string }) => (
  <a href={`tel:${number.replace(/[^\d+]/g, "")}`}>{number}</a>
);

const CONTACT: Field[] = [
  { name: "name", label: "Name", required: true, max: 80 },
  { name: "phone", label: "Nummer", type: "tel", required: true, max: 40 },
  {
    name: "note",
    label: "Notiz",
    max: 200,
    placeholder: "z. B. Hausverwaltung, Mo bis Fr",
  },
  { name: "emergency", label: "Im Notfall wichtig", type: "check" },
];
const FACT: Field[] = [
  {
    name: "label",
    label: "Was?",
    required: true,
    max: 80,
    placeholder: "z. B. Stromzähler, Kundennummer Internet",
  },
  { name: "value", label: "Wert", type: "area", required: true, max: 500 },
];
const PAYMENT: Field[] = [
  {
    name: "title",
    label: "Wofür?",
    required: true,
    max: 80,
    placeholder: "z. B. Miete",
  },
  { name: "amount", label: "Betrag pro Person (optional)", type: "euro" },
  {
    name: "first_due",
    label: "Zuerst fällig am",
    type: "date",
    required: true,
  },
  {
    name: "every",
    label: "Wiederholung",
    type: "pick",
    options: [
      [1, "Jeden Monat"],
      [3, "Alle 3 Monate"],
      [6, "Alle 6 Monate"],
      [12, "Jedes Jahr"],
      [0, "Einmalig"],
    ],
  },
  {
    name: "remind_days",
    label: "Zum ersten Mal erinnern",
    type: "pick",
    options: [
      [0, "Am Tag selbst"],
      [1, "1 Tag vorher"],
      [3, "3 Tage vorher"],
      [7, "1 Woche vorher"],
      [14, "2 Wochen vorher"],
      [30, "30 Tage vorher"],
    ],
  },
  { name: "people", label: "Wer zahlt?", type: "people" },
  { name: "note", label: "Notiz", max: 200 },
];
const RENT: Field[] = [
  {
    name: "title",
    label: "Wofür?",
    required: true,
    max: 80,
    placeholder: "z. B. Kaltmiete, Strom, Internet",
  },
  { name: "amount", label: "Betrag im Monat", type: "euro", required: true },
  { name: "people", label: "Wer teilt sich das?", type: "people" },
  { name: "note", label: "Notiz", max: 200 },
];

function Payments({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const today = localToday();
  const names = (ids: string[]) =>
    ids.map((id) => wg.users.find((u) => u.id === id)?.name).join(", ");

  const state = (p: PaymentRecord) => {
    const payers = wg.users.filter((u) => concerns(p, u.id));
    const dues = payers.map((u) => ({
      id: u.id,
      due: nextDue(p, u.id, wg.marks, today),
    }));
    const mine = dues.find((d) => d.id === me.id)?.due ?? null;
    const late = dues.filter((d) => d.due && d.due <= today).map((d) => d.id);
    const last = wg.marks
      .filter((m) => m.payment === p.id && m.user === me.id)
      .at(-1);
    return { mine, late, last };
  };

  return (
    <RecordCard
      title="Zahlungen"
      collection="payments"
      rows={wg.payments}
      fields={PAYMENT}
      defaults={{ every: 1, remind_days: 3 }}
      users={wg.users}
      run={run}
      nameOf={(p) => p.title}
      add="Zahlung hinzufügen"
      empty="Trage Miete, Strom oder Rundfunkbeitrag ein, dann erinnert dich die App rechtzeitig."
      render={(p) => {
        const { mine, late, last } = state(p);
        return (
          <>
            {mine && (
              <Check
                done={false}
                label={`${p.title}, fällig am ${shortDay(mine)}, ist bezahlt`}
                onChange={() =>
                  run(() =>
                    pb
                      .collection("payment_marks")
                      .create({ payment: p.id, user: me.id, due: mine }),
                  )
                }
              />
            )}
            <div className="grow">
              <b>
                {p.title}
                {p.amount > 0 && `, ${formatEuro(p.amount)}`}
              </b>
              {mine && (
                <small className={mine < today ? "late" : ""}>
                  Für dich fällig am {shortDay(mine)}
                </small>
              )}
              {late.length > 0 && <small>Noch offen bei: {names(late)}</small>}
              {p.note && <small>{p.note}</small>}
              {last && (
                <small>
                  Bezahlt für {shortDay(last.due)}{" "}
                  <button
                    className="link small"
                    onClick={() =>
                      run(() => pb.collection("payment_marks").delete(last.id))
                    }
                  >
                    Rückgängig
                  </button>
                </small>
              )}
            </div>
          </>
        );
      }}
    >
      {wg.payments.length > 0 && (
        <p className="muted">Hake ab, was du überwiesen hast.</p>
      )}
    </RecordCard>
  );
}

function RentCosts({ wg, run }: { wg: Wg; run: Run }) {
  const total = wg.rent.reduce((sum, r) => sum + r.amount, 0);
  const everyone = wg.users.map((u) => u.id);
  return (
    <RecordCard
      title="Mietkosten im Monat"
      collection="rent_items"
      rows={wg.rent}
      fields={RENT}
      users={wg.users}
      run={run}
      nameOf={(r) => r.title}
      add="Posten hinzufügen"
      empty="Trage Kaltmiete, Nebenkosten, Strom und Internet einzeln ein. Die App rechnet aus, wer wie viel zahlt."
      render={(r) => (
        <div className="grow">
          <span className="split">
            <b>{r.title}</b>
            <b className="money">{formatEuro(r.amount)}</b>
          </span>
          <span className="bar" aria-hidden="true">
            <span style={{ width: `${(r.amount / total) * 100}%` }} />
          </span>
          <small>
            {Math.round((r.amount / total) * 100)} % ·{" "}
            {r.people.length === 0
              ? "alle zu gleichen Teilen"
              : r.people
                  .map((id) => wg.users.find((u) => u.id === id)?.name)
                  .join(", ")}
            {r.note && ` · ${r.note}`}
          </small>
        </div>
      )}
    >
      {wg.rent.length > 0 && (
        <div className="totals">
          <span className="split">
            <b>Zusammen</b>
            <b className="money">{formatEuro(total)}</b>
          </span>
          {wg.users.map((u) => (
            <span className="split" key={u.id}>
              <span>{u.name}</span>
              <span className="money">
                {formatEuro(shareOf(u.id, wg.rent, everyone))}
              </span>
            </span>
          ))}
        </div>
      )}
    </RecordCard>
  );
}

function PeopleData({ wg }: { wg: Wg }) {
  return (
    <Card title="Mitbewohner erreichen">
      {wg.users.map((u) => (
        <div className="row top" key={u.id}>
          <Avatar user={u} />
          <div className="grow">
            <b>{u.name}</b>
            {u.phone && <Phone number={u.phone} />}
            {u.birthday && <small>Geburtstag: {fullDay(u.birthday)}</small>}
            {(u.emergency_name || u.emergency_phone) && (
              <small>
                Im Notfall: {u.emergency_name}{" "}
                {u.emergency_phone && <Phone number={u.emergency_phone} />}
              </small>
            )}
            {u.about && <small className="lines">{u.about}</small>}
          </div>
        </div>
      ))}
      <p className="muted">
        Deine eigenen Angaben änderst du in <a href="#konto">deinem Konto</a>.
      </p>
    </Card>
  );
}

export function Infos({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const home = wg.household[0];
  return (
    <div className="cards">
      <RecordCard
        title="Wichtige Nummern"
        collection="contacts"
        rows={wg.contacts}
        fields={CONTACT}
        run={run}
        nameOf={(c) => c.name}
        add="Nummer hinzufügen"
        empty="Noch keine Nummern."
        render={(c) => (
          <div className="grow">
            <b>
              {c.name}
              {c.emergency && <span className="tag">Notfall</span>}
            </b>
            <Phone number={c.phone} />
            {c.note && <small>{c.note}</small>}
          </div>
        )}
      />
      <Payments wg={wg} me={me} run={run} />
      <RentCosts wg={wg} run={run} />
      <Waste wg={wg} run={run} />
      {home && <Address home={home} run={run} />}
      {home && <Wifi home={home} run={run} />}
      <GuestAccess wg={wg} run={run} />
      <RecordCard
        title="Wichtige Werte"
        collection="facts"
        rows={wg.facts}
        fields={FACT}
        run={run}
        nameOf={(f) => f.label}
        add="Wert hinzufügen"
        empty="Zum Beispiel Zählernummern, Vertragsnummern oder die IBAN für die Miete."
        render={(f) => (
          <div className="grow">
            <small>{f.label}</small>
            <b className="lines">{f.value}</b>
          </div>
        )}
      />
      <PeopleData wg={wg} />
    </div>
  );
}
