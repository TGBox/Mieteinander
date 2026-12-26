import { useState } from "react";
import { localToday } from "../../shared/dates";
import { pb, type Supply } from "./api";
import { type Field, RecordForm } from "./forms";
import { CATEGORIES } from "./Money";
import { Card, Check, DeleteButton } from "./ui";
import type { Run, Wg } from "./useWg";

const ITEM: Field[] = [
  {
    name: "title",
    label: "Was fehlt?",
    required: true,
    max: 80,
    placeholder: "z. B. Klopapier",
  },
  { name: "note", label: "Notiz", max: 120, placeholder: "z. B. 3-lagig" },
  { name: "keep", label: "Brauchen wir immer wieder (Vorrat)", type: "check" },
];
const BILL: Field[] = [
  {
    name: "amount",
    label: "Was hat alles zusammen gekostet?",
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

export function Shopping({ wg, run }: { wg: Wg; run: Run }) {
  const [picked, setPicked] = useState<string[]>([]);
  const missing = wg.supplies.filter((s) => s.needed);
  const stock = wg.supplies
    .filter((s) => s.keep && !s.needed)
    .sort((a, b) => a.title.localeCompare(b.title, "de"));
  // Someone else may have bought a picked item in the meantime
  const bought = missing.filter((s) => picked.includes(s.id));
  const hasManager = !!wg.household[0]?.bank_manager;
  const nameOf = (id: string) => wg.users.find((u) => u.id === id)?.name;

  const setNeeded = (id: string, needed: boolean) =>
    run(() => pb.collection("supplies").update(id, { needed }));

  async function add(values: Record<string, unknown>) {
    const title = String(values.title).toLowerCase();
    const known = wg.supplies.find((s) => s.title.toLowerCase() === title);
    return run(() =>
      known
        ? pb.collection("supplies").update(known.id, {
            needed: true,
            keep: known.keep || values.keep,
            note: values.note || known.note,
          })
        : pb.collection("supplies").create({ ...values, needed: true }),
    );
  }

  async function finish(bill?: Record<string, unknown>) {
    const done = await run(async () => {
      const batch = pb.createBatch();
      if (bill)
        batch.collection("purchases").create({
          title: titleOf(bought),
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

  return (
    <div className="cards">
      <Card title="Einkaufsliste">
        {missing.length === 0 && (
          <p className="muted">Alles da. Gerade fehlt nichts.</p>
        )}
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
              <b className={picked.includes(s.id) ? "struck" : ""}>{s.title}</b>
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
        {bought.length > 0 && (
          <div className="inset">
            <b>
              {bought.length === 1
                ? "1 Sache eingekauft"
                : `${bought.length} Sachen eingekauft`}
            </b>
            <RecordForm
              className=""
              fields={hasManager ? BILL : BILL.slice(0, 2)}
              initial={{ ask: true, category: "food" }}
              submit="In die Kasse eintragen"
              onSave={finish}
            />
            <button className="link" onClick={() => void finish()}>
              Ohne Betrag abhaken
            </button>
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
            Hier steht, was ihr als Vorrat markiert und gerade da habt.
          </p>
        )}
        {stock.map((s) => (
          <div className="row" key={s.id}>
            <div className="grow">
              <b>{s.title}</b>
              {s.note && <small>{s.note}</small>}
            </div>
            <button
              className="secondary"
              aria-label={`${s.title} ist leer`}
              onClick={() => setNeeded(s.id, true)}
            >
              Ist leer
            </button>
            <DeleteButton
              what={s.title}
              onDelete={() => run(() => pb.collection("supplies").delete(s.id))}
            />
          </div>
        ))}
      </Card>
    </div>
  );
}
