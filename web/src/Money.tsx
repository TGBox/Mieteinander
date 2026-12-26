import { useState } from "react";
import { localToday } from "../../shared/dates";
import { formatEuro, parseEuro } from "../../shared/money";
import {
  Hint,
  HOUSEHOLD,
  pb,
  type Category,
  type Proposal,
  type Purchase,
  type User,
} from "./api";
import { type Field, RecordCard, RecordForm } from "./forms";
import { nextDay } from "../../shared/payments";
import { Avatar, Card, DeleteButton, shortDay, when } from "./ui";
import type { Run, Wg } from "./useWg";

const STATUS = {
  logged: "Eingetragen",
  requested: "Angefragt",
  paid: "Zurückgezahlt",
  declined: "Abgelehnt",
  auto: "Regelmäßig",
} as const;

export const CATEGORIES: [Category, string][] = [
  ["food", "Lebensmittel"],
  ["household", "Haushalt"],
  ["fixed", "Verträge & Gebühren"],
  ["home", "Möbel & Technik"],
  ["leisure", "Freizeit"],
  ["other", "Sonstiges"],
];
const CATEGORY: Field = {
  name: "category",
  label: "Kategorie",
  type: "choice",
  options: CATEGORIES,
};
const RHYTHMS: [number, string][] = [
  [1, "Jeden Monat"],
  [2, "Alle 2 Monate"],
  [3, "Alle 3 Monate"],
  [6, "Alle 6 Monate"],
  [12, "Jedes Jahr"],
];
const REGULAR: Field[] = [
  {
    name: "title",
    label: "Wofür?",
    required: true,
    max: 100,
    placeholder: "z. B. Internet, Streaming, Putzmittel-Abo",
  },
  { name: "amount", label: "Betrag", type: "euro", required: true },
  CATEGORY,
  { name: "first_due", label: "Zuerst am", type: "date", required: true },
  { name: "every", label: "Wie oft?", type: "pick", options: RHYTHMS },
  { name: "note", label: "Notiz", max: 200 },
];
const PURCHASE: Field[] = [
  {
    name: "title",
    label: "Was hast du für die WG gekauft?",
    required: true,
    max: 120,
  },
  { name: "amount", label: "Betrag", type: "euro", required: true },
  { name: "bought_on", label: "Gekauft am", type: "date", required: true },
  CATEGORY,
  { name: "note", label: "Notiz", max: 200 },
  { name: "ask", label: "Geld vom WG-Konto anfragen", type: "check" },
];
const PROPOSAL: Field[] = [
  { name: "title", label: "Was sollten wir kaufen?", required: true, max: 120 },
  { name: "amount", label: "Geschätzter Preis (optional)", type: "euro" },
  { name: "reason", label: "Warum? (optional)", type: "area", max: 500 },
];

function Account({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const manager = wg.household[0]?.bank_manager ?? "";
  const isManager = manager === me.id;
  const [latest, ...older] = wg.balances;
  const open = wg.purchases
    .filter((p) => p.status === "requested")
    .reduce((sum, p) => sum + p.amount, 0);
  const name = wg.users.find((u) => u.id === manager)?.name;

  return (
    <Card title="WG-Konto">
      {latest ? (
        <div className="balance">
          <strong>{formatEuro(latest.amount)}</strong>
          <small>
            Stand {when(latest.created)}
            {latest.note && `, ${latest.note}`}
          </small>
          {open > 0 && (
            <small>
              Davon angefragt: {formatEuro(open)}. Danach bleiben{" "}
              {formatEuro(latest.amount - open)}.
            </small>
          )}
        </div>
      ) : (
        <p className="muted">
          {manager
            ? `Sobald ${isManager ? "du" : name} den ersten Kontostand einträgt${isManager ? "st" : ""}, sehen ihn hier alle.`
            : "Legt zuerst fest, wer das Konto verwaltet."}
        </p>
      )}
      {isManager && (
        <form
          className="inset"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const values = new FormData(form);
            void run(async () => {
              const amount = parseEuro(String(values.get("amount")));
              if (amount === null)
                throw new Hint("Bitte einen Betrag wie 340,50 eingeben.");
              await pb
                .collection("balances")
                .create({ amount, note: String(values.get("note")).trim() });
            }).then((saved) => saved && form.reset());
          }}
        >
          <div className="pair">
            <label>
              Neuer Kontostand
              <input
                name="amount"
                required
                inputMode="decimal"
                placeholder="z. B. 340,50"
              />
            </label>
            <label>
              Notiz (optional)
              <input
                name="note"
                maxLength={200}
                placeholder="z. B. nach der Miete"
              />
            </label>
          </div>
          <button className="primary">Kontostand eintragen</button>
        </form>
      )}
      {older.length > 0 && (
        <details>
          <summary>Verlauf</summary>
          {wg.balances.slice(0, -1).map((b, i) => {
            const change = b.amount - wg.balances[i + 1]!.amount;
            return (
              <div className="log" key={b.id}>
                <small>{when(b.created)}</small>
                <span className="grow">{b.note || "Kontostand"}</span>
                <span className="money">
                  {change > 0 && "+"}
                  {formatEuro(change)}
                </span>
              </div>
            );
          })}
        </details>
      )}
      <label>
        Verwaltet von
        <select
          value={manager}
          disabled={manager !== "" && !isManager}
          onChange={(e) => {
            const bank_manager = e.target.value;
            void run(() =>
              pb.collection("household").update(HOUSEHOLD, { bank_manager }),
            );
          }}
        >
          <option value="">Noch niemand</option>
          {wg.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
    </Card>
  );
}

function PurchaseRow({
  purchase: p,
  wg,
  me,
  run,
}: {
  purchase: Purchase;
  wg: Wg;
  me: User;
  run: Run;
}) {
  const buyer = wg.users.find((u) => u.id === p.buyer);
  const isManager = wg.household[0]?.bank_manager === me.id;
  const set = (status: Purchase["status"]) =>
    run(() => pb.collection("purchases").update(p.id, { status }));
  const mine = p.buyer === me.id;
  const auto = p.status === "auto";
  const category = CATEGORIES.find(([key]) => key === p.category)?.[1];
  return (
    <div className="entry">
      <div className="row">
        {!auto && <Avatar user={buyer} />}
        <div className="grow">
          <b>
            {p.title}, {formatEuro(p.amount)}
          </b>
          <small>
            {auto ? "WG-Kasse" : (buyer?.name ?? "Unbekannt")},{" "}
            {shortDay(p.bought_on)}
            {category && ` · ${category}`}
            {p.note && ` · ${p.note}`}
          </small>
        </div>
        <span className={`chip ${p.status === "paid" ? "good" : ""}`}>
          {STATUS[p.status]}
        </span>
      </div>
      <div className="buttons after">
        {isManager && p.status === "requested" && (
          <>
            <button className="primary" onClick={() => set("paid")}>
              Ist überwiesen
            </button>
            <button className="link" onClick={() => set("declined")}>
              Ablehnen
            </button>
          </>
        )}
        {isManager && p.status === "paid" && (
          <button className="link" onClick={() => set("requested")}>
            Doch noch offen
          </button>
        )}
        {mine && (p.status === "logged" || p.status === "declined") && (
          <button className="secondary" onClick={() => set("requested")}>
            {p.status === "declined" ? "Erneut anfragen" : "Geld anfragen"}
          </button>
        )}
        {(auto || (mine && p.status !== "paid")) && (
          <DeleteButton
            what={p.title}
            onDelete={() => run(() => pb.collection("purchases").delete(p.id))}
          />
        )}
      </div>
    </div>
  );
}

function ProposalRow({
  proposal: p,
  wg,
  me,
  run,
  onBuy,
}: {
  proposal: Proposal;
  wg: Wg;
  me: User;
  run: Run;
  onBuy: () => void;
}) {
  const votes = wg.votes.filter((v) => v.proposal === p.id);
  const mine = votes.find((v) => v.user === me.id);
  const names = (yes: boolean) =>
    votes
      .filter((v) => v.yes === yes)
      .map((v) => wg.users.find((u) => u.id === v.user)?.name ?? "Unbekannt")
      .join(", ") || "niemand";
  const vote = (yes: boolean) =>
    run(() =>
      mine
        ? pb.collection("votes").update(mine.id, { yes })
        : pb.collection("votes").create({ proposal: p.id, user: me.id, yes }),
    );
  const author = wg.users.find((u) => u.id === p.created_by);
  return (
    <div className="entry">
      <div className="row">
        <Avatar user={author} />
        <div className="grow">
          <b>
            {p.title}
            {p.amount > 0 && `, etwa ${formatEuro(p.amount)}`}
          </b>
          {p.reason && <small className="lines">{p.reason}</small>}
          <small>
            Dafür: {names(true)} · Dagegen: {names(false)}
          </small>
        </div>
        {p.status !== "open" && (
          <span className={`chip ${p.status === "accepted" ? "good" : ""}`}>
            {p.status === "accepted" ? "Angenommen" : "Abgelehnt"}
          </span>
        )}
      </div>
      <div className="buttons after">
        {p.status === "open" && (
          <>
            <button
              className={mine?.yes ? "primary" : "secondary"}
              aria-pressed={mine?.yes === true}
              onClick={() => vote(true)}
            >
              Dafür
            </button>
            <button
              className={mine && !mine.yes ? "primary" : "secondary"}
              aria-pressed={mine?.yes === false}
              onClick={() => vote(false)}
            >
              Dagegen
            </button>
            {p.created_by === me.id && (
              <DeleteButton
                what={p.title}
                label="Zurückziehen"
                onDelete={() =>
                  run(() => pb.collection("proposals").delete(p.id))
                }
              />
            )}
          </>
        )}
        {p.status === "accepted" && (
          <button className="secondary" onClick={onBuy}>
            Ich habe es gekauft
          </button>
        )}
      </div>
    </div>
  );
}

function RegularCosts({ wg, run }: { wg: Wg; run: Run }) {
  const today = localToday();
  const perMonth = wg.regularCosts.reduce(
    (sum, c) => sum + c.amount / c.every,
    0,
  );
  return (
    <RecordCard
      title="Regelmäßige Ausgaben"
      collection="regular_costs"
      rows={wg.regularCosts}
      fields={REGULAR}
      defaults={{ category: "fixed", every: 1, first_due: today }}
      run={run}
      nameOf={(c) => c.title}
      add="Regelmäßige Ausgabe hinzufügen"
      empty="Was geht immer wieder vom WG-Konto ab? Die App trägt es am richtigen Tag selbst bei den Käufen ein."
      render={(c) => (
        <div className="grow">
          <span className="split">
            <b>{c.title}</b>
            <b className="money">{formatEuro(c.amount)}</b>
          </span>
          <small>
            {RHYTHMS.find(([every]) => every === c.every)?.[1] ??
              `Alle ${c.every} Monate`}
            , nächstes Mal am {shortDay(nextDay(c, today))}
            {c.note && ` · ${c.note}`}
          </small>
        </div>
      )}
    >
      {wg.regularCosts.length > 0 && (
        <p className="muted">
          Im Schnitt sind das {formatEuro(perMonth)} pro Monat. Die Miete steht
          unter <a href="#infos">Infos</a>.
        </p>
      )}
    </RecordCard>
  );
}

export function Money({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [draft, setDraft] = useState<Partial<Purchase> | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const hasManager = !!wg.household[0]?.bank_manager;
  const isOpen = (p: Purchase) => p.status === "requested";
  const purchases = [
    ...wg.purchases.filter(isOpen),
    ...wg.purchases.filter((p) => !isOpen(p)),
  ];
  const proposals = [
    ...wg.proposals.filter((p) => p.status === "open"),
    ...wg.proposals.filter((p) => p.status !== "open").slice(0, 5),
  ];

  return (
    <div className="cards">
      <Account wg={wg} me={me} run={run} />
      <Card title="Einkaufsvorschläge">
        {proposals.length === 0 && (
          <p className="muted">
            Braucht ihr etwas Neues? Schlag es vor, und die anderen stimmen ab.
          </p>
        )}
        {proposals.map((p) => (
          <ProposalRow
            key={p.id}
            proposal={p}
            wg={wg}
            me={me}
            run={run}
            onBuy={() => setDraft({ title: p.title, amount: p.amount })}
          />
        ))}
        {suggesting ? (
          <RecordForm
            fields={PROPOSAL}
            submit="Vorschlagen"
            onCancel={() => setSuggesting(false)}
            onSave={async (values) => {
              const saved = await run(() =>
                pb.collection("proposals").create(values),
              );
              if (saved) setSuggesting(false);
              return saved;
            }}
          />
        ) : (
          <button className="secondary" onClick={() => setSuggesting(true)}>
            Einkauf vorschlagen
          </button>
        )}
        <p className="muted">
          Angenommen ist ein Vorschlag, wenn mehr als die Hälfte der Anwesenden
          dafür ist.
        </p>
      </Card>
      <RegularCosts wg={wg} run={run} />
      <Card title="Käufe für die WG" wide>
        <p className="muted">
          Wohin das Geld geht, zeigen die <a href="#statistik">Statistiken</a>.
        </p>
        {draft ? (
          <RecordForm
            key={draft.title ?? ""}
            fields={
              hasManager ? PURCHASE : PURCHASE.filter((f) => f.name !== "ask")
            }
            initial={{
              bought_on: localToday(),
              ask: true,
              category: "household",
              ...draft,
            }}
            submit="Kauf eintragen"
            onCancel={() => setDraft(null)}
            onSave={async ({ ask, ...values }) => {
              const saved = await run(() =>
                pb.collection("purchases").create({
                  ...values,
                  status: ask ? "requested" : "logged",
                }),
              );
              if (saved) setDraft(null);
              return saved;
            }}
          />
        ) : (
          <button className="primary" onClick={() => setDraft({})}>
            Kauf eintragen
          </button>
        )}
        {purchases.length === 0 && (
          <p className="muted">Noch keine Käufe eingetragen.</p>
        )}
        {(showAll ? purchases : purchases.slice(0, 10)).map((p) => (
          <PurchaseRow key={p.id} purchase={p} wg={wg} me={me} run={run} />
        ))}
        {purchases.length > 10 && !showAll && (
          <button className="link" onClick={() => setShowAll(true)}>
            Ältere Käufe anzeigen
          </button>
        )}
      </Card>
    </div>
  );
}
