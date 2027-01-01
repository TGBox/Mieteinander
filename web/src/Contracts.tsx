import { localToday } from "../../shared/dates";
import { formatEuro } from "../../shared/money";
import { Cards } from "./Cards";
import { type Contract, pb } from "./api";
import { type Field, RecordCard } from "./forms";
import { Avatar, Card, fullDay } from "./ui";
import type { Run, Wg } from "./useWg";

const RHYTHMS: [number, string][] = [
  [1, "im Monat"],
  [3, "im Vierteljahr"],
  [6, "im Halbjahr"],
  [12, "im Jahr"],
  [0, "einmalig"],
];

const fieldsOf = (wg: Wg): Field[] => [
  {
    name: "title",
    label: "Welcher Vertrag?",
    required: true,
    max: 100,
    placeholder: "z. B. Strom, Internet, Hausratversicherung",
  },
  {
    name: "holders",
    label: "Wer hat ihn abgeschlossen?",
    type: "people",
    exact: true,
  },
  {
    name: "outside",
    label: "Jemand ohne Konto in der App (optional)",
    max: 100,
    placeholder: "z. B. eine frühere Mitbewohnerin",
  },
  { name: "provider", label: "Anbieter", max: 100 },
  { name: "number", label: "Vertrags- oder Kundennummer", max: 80 },
  { name: "amount", label: "Kosten (optional)", type: "euro" },
  { name: "every", label: "Zeitraum", type: "pick", options: RHYTHMS },
  { name: "starts_on", label: "Beginn (optional)", type: "date" },
  { name: "ends_on", label: "Läuft bis (optional)", type: "date" },
  {
    name: "cancel_by",
    label: "Spätestens kündigen am (optional)",
    type: "date",
  },
  {
    name: "remind_days",
    label: "Vorher erinnern",
    type: "pick",
    options: [
      [7, "1 Woche vorher"],
      [14, "2 Wochen vorher"],
      [30, "1 Monat vorher"],
      [90, "3 Monate vorher"],
    ],
  },
  {
    name: "document",
    label: "Gehört zu diesem Dokument (optional)",
    type: "choice",
    options: [
      ["", "Keins"],
      ...wg.documents.map((d): [string, string] => [d.id, d.title]),
    ],
  },
  { name: "note", label: "Notiz (optional)", type: "area", max: 500 },
];

function ContractRow({
  contract: c,
  wg,
  run,
}: {
  contract: Contract;
  wg: Wg;
  run: Run;
}) {
  const today = localToday();
  const holders = [
    ...c.holders.map((id) => wg.users.find((u) => u.id === id)?.name),
    c.outside,
  ].filter(Boolean);
  const document = wg.documents.find((d) => d.id === c.document);
  const rhythm = RHYTHMS.find(([every]) => every === c.every)?.[1];
  return (
    <div className="grow gap">
      <b>{c.title}</b>
      <span>
        {holders.length > 0
          ? `Abgeschlossen von ${holders.join(", ")}`
          : "Noch nicht festgelegt, wer ihn abgeschlossen hat"}
      </span>
      {(c.provider || c.number) && (
        <small>
          {[c.provider, c.number && `Nr. ${c.number}`]
            .filter(Boolean)
            .join(" · ")}
        </small>
      )}
      {c.amount > 0 && (
        <small>
          {formatEuro(c.amount)} {rhythm}
        </small>
      )}
      {(c.starts_on || c.ends_on) && (
        <small>
          {[
            c.starts_on && `Seit ${fullDay(c.starts_on)}`,
            c.ends_on && `läuft bis ${fullDay(c.ends_on)}`,
          ]
            .filter(Boolean)
            .join(", ")}
        </small>
      )}
      {c.cancel_by && (
        <small className={c.cancel_by < today ? "late" : ""}>
          Kündigen bis {fullDay(c.cancel_by)}{" "}
          <button
            className="link small"
            onClick={() =>
              run(() =>
                pb.collection("contracts").update(c.id, { cancel_by: "" }),
              )
            }
          >
            Frist erledigt
          </button>
        </small>
      )}
      {document && (
        <small>
          Dokument: <a href="#dokumente">{document.title}</a>
        </small>
      )}
      {c.note && <small className="lines">{c.note}</small>}
    </div>
  );
}

/** The same contracts, seen from the people */
function Holders({ wg }: { wg: Wg }) {
  const titles = (contracts: Contract[]) =>
    contracts.map((c) => c.title).join(", ");
  const open = wg.contracts.filter((c) => c.holders.length === 0 && !c.outside);
  const outside = wg.contracts.filter((c) => c.outside);
  return (
    <Card title="Wer hat was?">
      {wg.users.map((u) => (
        <div className="row" key={u.id}>
          <Avatar user={u} />
          <div className="grow">
            <b>{u.name}</b>
            <small>
              {titles(wg.contracts.filter((c) => c.holders.includes(u.id))) ||
                "Kein Vertrag"}
            </small>
          </div>
        </div>
      ))}
      {outside.map((c) => (
        <div className="row" key={c.id}>
          <Avatar user={undefined} />
          <div className="grow">
            <b>{c.outside}</b>
            <small>{c.title}</small>
          </div>
        </div>
      ))}
      {open.length > 0 && <p className="muted">Noch offen: {titles(open)}</p>}
      <p className="muted">
        Zieht jemand aus, seht ihr hier, welche Verträge übergeben oder
        gekündigt werden müssen.
      </p>
    </Card>
  );
}

export function Contracts({ wg, run }: { wg: Wg; run: Run }) {
  return (
    <Cards>
      <RecordCard
        title="Verträge der WG"
        collection="contracts"
        rows={wg.contracts}
        fields={fieldsOf(wg)}
        defaults={{ every: 1, remind_days: 30, holders: [] }}
        users={wg.users}
        run={run}
        nameOf={(c) => c.title}
        add="Vertrag hinzufügen"
        empty="Haltet fest, wer Strom, Internet, Versicherungen oder den Mietvertrag abgeschlossen hat."
        render={(c) => <ContractRow contract={c} wg={wg} run={run} />}
      />
      {wg.contracts.length > 0 && <Holders wg={wg} />}
    </Cards>
  );
}
