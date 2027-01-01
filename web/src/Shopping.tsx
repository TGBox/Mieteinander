import { useState } from "react";
import { localToday } from "../../shared/dates";
import { Cards } from "./Cards";
import { pb, type Supply, type User } from "./api";
import { type Field, RecordForm } from "./forms";
import { CATEGORIES } from "./Money";
import { emptyLine, findSupply, Receipt } from "./Receipt";
import { Card, Check, DeleteButton } from "./ui";
import type { Run, Wg } from "./useWg";

const MINE = "mine";
const FOR: Field = {
  name: "owner",
  label: "Für wen?",
  type: "choice",
  options: [
    ["", "Für die ganze WG"],
    [MINE, "Nur für mich"],
  ],
};
const ITEM: Field[] = [
  {
    name: "title",
    label: "Was fehlt?",
    required: true,
    max: 80,
    placeholder: "z. B. Klopapier",
  },
  { name: "note", label: "Notiz", max: 120, placeholder: "z. B. 3-lagig" },
  FOR,
  { name: "keep", label: "Brauchen wir immer wieder (Vorrat)", type: "check" },
];
const STOCK: Field[] = [
  {
    name: "title",
    label: "Was ist da?",
    required: true,
    max: 80,
    placeholder: "z. B. Reis",
  },
  { name: "note", label: "Notiz", max: 120, placeholder: "z. B. 2 kg" },
  FOR,
];
const BILL: Field[] = [
  {
    name: "amount",
    label: "Was hat es für die WG gekostet?",
    type: "euro",
    required: true,
  },
  {
    name: "category",
    label: "Kategorie",
    type: "choice",
    options: CATEGORIES,
  },
  { name: "ask", label: "Geld vom WG-Konto anfragen", type: "check" },
];
const TITLE_LENGTH = 120;

/** Supplies go back on the shelf, everything else leaves the list. */
const putAway = (batch: ReturnType<typeof pb.createBatch>, items: Supply[]) => {
  for (const { id, keep } of items)
    if (keep) batch.collection("supplies").update(id, { needed: false });
    else batch.collection("supplies").delete(id);
};

function titleOf(items: Supply[]): string {
  const title = `Einkauf: ${items.map((s) => s.title).join(", ")}`;
  return title.length > TITLE_LENGTH
    ? `${title.slice(0, TITLE_LENGTH - 2)} …`
    : title;
}

export function Shopping({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [receipt, setReceipt] = useState(false);
  const [adding, setAdding] = useState(false);
  const missing = wg.supplies.filter(
    (s) => s.needed && (!s.owner || s.owner === me.id),
  );
  // First what is for everyone, then mine, then what belongs to others
  const rank = (s: Supply) => (s.owner === "" ? 0 : s.owner === me.id ? 1 : 2);
  const stock = wg.supplies
    .filter((s) => s.keep && !s.needed)
    .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "de"));
  // Someone else may have bought a picked item in the meantime
  const bought = missing.filter((s) => picked.includes(s.id));
  const shared = bought.filter((s) => !s.owner);
  const hasManager = !!wg.household[0]?.bank_manager;
  const nameOf = (id: string) => wg.users.find((u) => u.id === id)?.name;

  const setNeeded = (id: string, needed: boolean) =>
    run(() => pb.collection("supplies").update(id, { needed }));

  async function add(values: Record<string, unknown>) {
    const owner = values.owner === MINE ? me.id : "";
    const known = findSupply(wg, String(values.title), owner);
    return run(() =>
      known
        ? pb.collection("supplies").update(known.id, {
            needed: true,
            keep: known.keep || values.keep,
            note: values.note || known.note,
          })
        : pb.collection("supplies").create({ ...values, owner, needed: true }),
    );
  }

  async function finish(bill?: Record<string, unknown>) {
    const done = await run(async () => {
      const batch = pb.createBatch();
      if (bill)
        batch.collection("purchases").create({
          title: titleOf(shared),
          amount: bill.amount,
          bought_on: localToday(),
          category: bill.category,
          status: bill.ask ? "requested" : "logged",
        });
      putAway(batch, bought);
      await batch.send();
    });
    if (done) setPicked([]);
    return done;
  }

  /** Something that is already there */
  async function addStock({
    title,
    note,
    owner: choice,
  }: Record<string, unknown>) {
    const owner = choice === MINE ? me.id : "";
    const known = findSupply(wg, String(title), owner);
    const values = { keep: true, needed: false };
    const saved = await run(() =>
      known
        ? pb
            .collection("supplies")
            .update(known.id, { ...values, note: note || known.note })
        : pb.collection("supplies").create({ title, note, owner, ...values }),
    );
    if (saved) setAdding(false);
    return saved;
  }

  return (
    <Cards>
      <Card title="Einkaufsliste">
        {missing.length === 0 && (
          <p className="muted">Alles da. Gerade fehlt nichts.</p>
        )}
        <div className="entries">
          {missing.map((s) => (
            <div className="row" key={s.id}>
              <Check
                done={picked.includes(s.id)}
                label={`${s.title} ist im Korb`}
                onChange={async (done) => {
                  setPicked((old) =>
                    done ? [...old, s.id] : old.filter((id) => id !== s.id),
                  );
                  return true;
                }}
              />
              <div className="grow">
                <b className={picked.includes(s.id) ? "struck" : ""}>
                  {s.title}
                  {s.owner && <span className="tag">Nur für dich</span>}
                </b>
                <small>
                  {[s.note, nameOf(s.marked_by) && `von ${nameOf(s.marked_by)}`]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              {s.keep ? (
                <button className="link" onClick={() => setNeeded(s.id, false)}>
                  Doch noch da
                </button>
              ) : (
                <DeleteButton
                  what={s.title}
                  onDelete={() =>
                    run(() => pb.collection("supplies").delete(s.id))
                  }
                />
              )}
            </div>
          ))}
        </div>
        {bought.length > 0 && receipt && (
          <Receipt
            wg={wg}
            me={me}
            run={run}
            initial={bought.map((b) => ({
              ...emptyLine(b.owner !== ""),
              title: b.title,
            }))}
            onBatch={(batch, stocked) =>
              putAway(
                batch,
                bought.filter((s) => !stocked.has(s.id)),
              )
            }
            onDone={() => {
              setPicked([]);
              setReceipt(false);
            }}
            onCancel={() => setReceipt(false)}
          />
        )}
        {bought.length > 0 && !receipt && (
          <div className="inset">
            <b>
              {bought.length === 1
                ? "1 Sache eingekauft"
                : `${bought.length} Sachen eingekauft`}
            </b>
            {shared.length > 0 && (
              <RecordForm
                className=""
                fields={hasManager ? BILL : BILL.slice(0, 2)}
                initial={{ ask: true, category: "food" }}
                submit="In die Kasse eintragen"
                onSave={finish}
              />
            )}
            {shared.length > 0 && shared.length < bought.length && (
              <small>
                Trag nur den Betrag für die WG ein. Was nur für dich ist, wird
                einfach abgehakt.
              </small>
            )}
            <div className="buttons">
              <button className="secondary" onClick={() => setReceipt(true)}>
                Kassenzettel einzeln eintragen
              </button>
              <button className="link" onClick={() => void finish()}>
                Ohne Betrag abhaken
              </button>
            </div>
          </div>
        )}
        {missing.length > 0 && bought.length === 0 && (
          <p className="muted">
            Hake ab, was im Korb liegt. Danach trägst du den Betrag ein, und der
            Einkauf steht in der Kasse.
          </p>
        )}
        <RecordForm
          className="divided"
          fields={ITEM}
          submit="Auf die Liste"
          onSave={add}
        />
      </Card>
      <Card title="Vorräte">
        <p className="muted">
          Etwas ist leer gegangen? Ein Tipp genügt, dann steht es auf der Liste.
        </p>
        {stock.length === 0 && (
          <p className="muted">
            Hier steht, was gerade da ist. Bei persönlichen Dingen sehen alle,
            wem sie gehören.
          </p>
        )}
        <div className="entries">
          {stock.map((s) => {
            const mine = s.owner === me.id;
            return (
              <div className="row" key={s.id}>
                <div className="grow">
                  <b>
                    {s.title}
                    {s.owner && (
                      <span className="tag">
                        {mine ? "Nur für dich" : `Gehört ${nameOf(s.owner)}`}
                      </span>
                    )}
                  </b>
                  {s.note && <small>{s.note}</small>}
                  {mine && (
                    <button
                      className="link small fit"
                      aria-label={`${s.title} für alle freigeben`}
                      onClick={() =>
                        run(() =>
                          pb.collection("supplies").update(s.id, { owner: "" }),
                        )
                      }
                    >
                      Für alle freigeben
                    </button>
                  )}
                </div>
                {(!s.owner || mine) && (
                  <>
                    <button
                      className="secondary"
                      aria-label={`${s.title} ist leer`}
                      onClick={() => setNeeded(s.id, true)}
                    >
                      Ist leer
                    </button>
                    <DeleteButton
                      what={s.title}
                      onDelete={() =>
                        run(() => pb.collection("supplies").delete(s.id))
                      }
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
        {adding ? (
          <RecordForm
            fields={STOCK}
            onSave={addStock}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button className="secondary" onClick={() => setAdding(true)}>
            Vorrat hinzufügen
          </button>
        )}
      </Card>
    </Cards>
  );
}
