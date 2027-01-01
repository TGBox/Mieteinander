import { useState } from "react";
import { firstOfMonth } from "../../shared/calendar";
import { type Day, localToday } from "../../shared/dates";
import { formatEuro, hasShares, shareOf } from "../../shared/money";
import {
  addMonths,
  concerns,
  dueDays,
  nextDue,
  withRent,
} from "../../shared/payments";
import { Cards } from "./Cards";
import { type PaymentRecord, pb, type User } from "./api";
import { type Field, RecordCard, RecordForm } from "./forms";
import { Account } from "./Money";
import {
  Avatar,
  Card,
  Check,
  DeleteButton,
  fullDay,
  monthName,
  shortDay,
} from "./ui";
import type { Run, Wg } from "./useWg";

const REMIND: Field = {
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
};
const DUE: Field[] = [
  {
    name: "first_due",
    label: "Zum ersten Mal fällig am (danach jeden Monat)",
    type: "date",
    required: true,
  },
  REMIND,
  {
    name: "note",
    label: "Wohin? (optional)",
    max: 200,
    placeholder: "z. B. auf das WG-Konto, Verwendungszweck Miete",
  },
];
const PAYMENT: Field[] = [
  {
    name: "title",
    label: "Wofür?",
    required: true,
    max: 80,
    placeholder: "z. B. Rundfunkbeitrag, Semesterticket",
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
  REMIND,
  { name: "people", label: "Wer zahlt?", type: "people" },
  { name: "note", label: "Notiz", max: 200 },
];
const RENT: Field[] = [
  {
    name: "title",
    label: "Wofür?",
    required: true,
    max: 80,
    placeholder: "z. B. Kaltmiete, Nebenkosten, Internet",
  },
  { name: "amount", label: "Betrag im Monat", type: "euro", required: true },
  { name: "shares", label: "Aufteilung", type: "shares" },
  { name: "note", label: "Notiz", max: 200 },
];

/** The usual day for a rent. Not in the past, so nobody is late right away. */
const nextFirst = (today: Day): Day =>
  firstOfMonth(today) === today ? today : firstOfMonth(addMonths(today, 1));

type Props = { wg: Wg; me: User; run: Run };

/** All payments, the rent with what everyone has to pay */
export const paymentsOf = (wg: Wg): PaymentRecord[] =>
  wg.payments.map((p) =>
    withRent(
      p,
      wg.rent,
      wg.users.map((u) => u.id),
    ),
  );

/** The whole rent, everyone's part and who has paid it, month by month */
function RentMonth({ wg, me, run }: Props) {
  const [chosen, setChosen] = useState<Day | "">("");
  const [editing, setEditing] = useState(false);
  const today = localToday();
  const payment = paymentsOf(wg).find((p) => p.rent);
  const total = wg.rent.reduce((sum, r) => sum + r.amount, 0);
  const everyone = wg.users.map((u) => u.id);
  const isManager = wg.household[0]?.bank_manager === me.id;

  const months = payment
    ? dueDays(payment, addMonths(today, -12), addMonths(today, 1))
    : [];
  const past = months.filter((day) => day.slice(0, 7) <= today.slice(0, 7));
  const due =
    chosen && months.includes(chosen)
      ? chosen
      : (past.at(-1) ?? months[0] ?? payment?.first_due ?? "");
  const index = months.indexOf(due);
  const rows = wg.users
    .map((user) => {
      const mark = wg.marks.find(
        (m) => m.payment === payment?.id && m.user === user.id && m.due === due,
      );
      const share = shareOf(user.id, wg.rent, everyone);
      // What was paid stays, even if the rent has changed since
      return { user, mark, amount: mark?.amount || share };
    })
    .filter((r) => r.amount > 0);
  const paid = rows.filter((r) => r.mark).reduce((sum, r) => sum + r.amount, 0);
  const expected = rows.reduce((sum, r) => sum + r.amount, 0);

  const save = async (values: Record<string, unknown>) => {
    const saved = await run(() =>
      payment
        ? pb.collection("payments").update(payment.id, values)
        : pb
            .collection("payments")
            .create({ ...values, title: "Miete", rent: true, every: 1 }),
    );
    if (saved) setEditing(false);
    return saved;
  };

  if (wg.rent.length === 0)
    return (
      <Card title="Miete">
        <p className="muted">
          Tragt unter „Woraus sich die Miete ergibt“ ein, was ihr im Monat
          zahlt. Danach seht ihr hier die Gesamtmiete, den Anteil jeder Person
          und wer schon bezahlt hat.
        </p>
      </Card>
    );
  return (
    <Card title="Miete">
      <div className="balance">
        <strong>{formatEuro(total)}</strong>
        <small>Gesamtmiete im Monat</small>
      </div>
      {payment && due && (
        <div className="week">
          <button
            className="secondary"
            disabled={index <= 0}
            onClick={() => setChosen(months[index - 1]!)}
          >
            Zurück
          </button>
          <span aria-live="polite">{monthName(due)}</span>
          <button
            className="secondary"
            disabled={index < 0 || index >= months.length - 1}
            onClick={() => setChosen(months[index + 1]!)}
          >
            Weiter
          </button>
        </div>
      )}
      {rows.map(({ user, mark, amount }) => {
        const may = payment && (user.id === me.id || isManager);
        return (
          <div className="row" key={user.id}>
            {may ? (
              <Check
                done={!!mark}
                label={`Miete von ${user.name} für ${monthName(due)} ist bezahlt`}
                onChange={(done) =>
                  run(async () => {
                    const marks = pb.collection("payment_marks");
                    if (!done && mark) await marks.delete(mark.id);
                    if (done)
                      await marks.create({
                        payment: payment.id,
                        user: user.id,
                        due,
                      });
                  })
                }
              />
            ) : (
              <Avatar user={user} />
            )}
            <div className="grow">
              <b>{user.id === me.id ? `${user.name} (du)` : user.name}</b>
              <small className="money">{formatEuro(amount)}</small>
            </div>
            {payment && (
              <span className={`chip ${mark ? "good" : ""}`}>
                {mark ? "Bezahlt" : due < today ? "Überfällig" : "Offen"}
              </span>
            )}
          </div>
        );
      })}
      {payment && !editing && (
        <>
          <span className="bar" aria-hidden="true">
            <span
              style={{ width: `${expected ? (paid / expected) * 100 : 0}%` }}
            />
          </span>
          <small>
            {formatEuro(paid)} von {formatEuro(expected)} bezahlt, fällig am{" "}
            {fullDay(due)}
            {payment.note && ` · ${payment.note}`}
          </small>
          <p className="muted">
            Jede Person hakt ihren eigenen Anteil ab. Wer das WG-Konto
            verwaltet, kann das für alle tun.
          </p>
          <div className="buttons">
            <button className="link" onClick={() => setEditing(true)}>
              Fälligkeit und Erinnerung ändern
            </button>
          </div>
        </>
      )}
      {(!payment || editing) && (
        <>
          {!payment && (
            <p className="muted">
              Legt fest, wann die Miete fällig ist. Dann könnt ihr sie jeden
              Monat abhaken, und die App erinnert alle an ihren Anteil.
            </p>
          )}
          <RecordForm
            fields={DUE}
            initial={payment ?? { first_due: nextFirst(today), remind_days: 3 }}
            onSave={save}
            onCancel={payment ? () => setEditing(false) : undefined}
          />
          {payment && (
            <DeleteButton
              what="Fälligkeit und alle Häkchen der Miete"
              label="Nicht mehr abhaken und erinnern"
              onDelete={() =>
                run(() => pb.collection("payments").delete(payment.id)).then(
                  (done) => done && setEditing(false),
                )
              }
            />
          )}
        </>
      )}
    </Card>
  );
}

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

  const payments = wg.payments.filter((p) => !p.rent);
  return (
    <RecordCard
      title="Weitere Zahlungen"
      collection="payments"
      rows={payments}
      fields={PAYMENT}
      defaults={{ every: 1, remind_days: 3 }}
      users={wg.users}
      run={run}
      nameOf={(p) => p.title}
      add="Zahlung hinzufügen"
      empty="Trage Strom, Rundfunkbeitrag oder anderes ein, was jede Person selbst überweist. Die App erinnert rechtzeitig."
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
      {payments.length > 0 && (
        <p className="muted">Hake ab, was du überwiesen hast.</p>
      )}
    </RecordCard>
  );
}

function RentItems({ wg, run }: { wg: Wg; run: Run }) {
  const total = wg.rent.reduce((sum, r) => sum + r.amount, 0);
  const everyone = wg.users.map((u) => u.id);
  const missing =
    total -
    everyone.reduce((sum, id) => sum + shareOf(id, wg.rent, everyone), 0);
  const nameOf = (id: string) => wg.users.find((u) => u.id === id)?.name;
  return (
    <RecordCard
      title="Woraus sich die Miete ergibt"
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
            {hasShares(r)
              ? wg.users
                  .filter((u) => r.shares![u.id])
                  .map((u) => `${u.name} ${formatEuro(r.shares![u.id]!)}`)
                  .join(", ")
              : r.people.length === 0
                ? "alle zu gleichen Teilen"
                : r.people.map(nameOf).join(", ")}
            {r.note && ` · ${r.note}`}
          </small>
        </div>
      )}
    >
      {missing > 0 && (
        <p className="error">
          {formatEuro(missing)} sind niemandem zugeteilt, zum Beispiel weil
          jemand ausgezogen ist. Passt die Anteile an.
        </p>
      )}
    </RecordCard>
  );
}

export function Rent({ wg, me, run }: Props) {
  return (
    <Cards>
      <RentMonth wg={wg} me={me} run={run} />
      <Account wg={wg} me={me} run={run} />
      <RentItems wg={wg} run={run} />
      <Payments wg={wg} me={me} run={run} />
    </Cards>
  );
}
