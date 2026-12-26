import { addDays, localToday } from "../../shared/dates";
import { linesOf } from "../../shared/lists";
import { type Dish, type Meal, pb, type User } from "./api";
import { useState } from "react";
import { type Field, RecordCard, RecordForm } from "./forms";
import { Card, longDay } from "./ui";
import type { Run, Wg } from "./useWg";

const INGREDIENTS: Field = {
  name: "ingredients",
  label: "Zutaten (eine pro Zeile, optional)",
  type: "area",
  max: 1000,
  placeholder: "Nudeln 500 g\nTomaten\nKäse",
};
const DISH: Field[] = [
  { name: "title", label: "Gericht", required: true, max: 100 },
  INGREDIENTS,
  { name: "note", label: "Notiz oder Link zum Rezept", max: 300 },
];
const MEAL: Field[] = [
  {
    name: "title",
    label: "Was gibt es?",
    required: true,
    max: 100,
    placeholder: "z. B. Lasagne",
  },
  { name: "day", label: "Wann?", type: "date", required: true },
  { name: "cook", label: "Wer kocht?", type: "user", required: true },
  INGREDIENTS,
  {
    name: "note",
    label: "Notiz (optional)",
    max: 300,
    placeholder: "z. B. ab 19 Uhr, vegetarisch",
  },
];

const TITLE_LENGTH = 80;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Pick what is missing and put it on the shopping list in one go. */
function Ingredients({ meal, wg, run }: { meal: Meal; wg: Wg; run: Run }) {
  const [open, setOpen] = useState(false);
  const items = linesOf(meal.ingredients).map((line) => {
    const title = line.slice(0, TITLE_LENGTH);
    return { title, supply: wg.supplies.find((s) => same(s.title, title)) };
  });
  if (items.length === 0) return null;
  const listed = items.filter((i) => i.supply?.needed);
  const rest = items.filter((i) => !i.supply?.needed);
  return (
    <>
      <small>
        Zutaten: {items.map((i) => i.title).join(", ")}
        {listed.length > 0 && ` (${listed.length} davon auf der Einkaufsliste)`}
      </small>
      {open && (
        <form
          className="inset"
          onSubmit={(event) => {
            event.preventDefault();
            const chosen = new FormData(event.currentTarget).getAll("item");
            const missing = rest.filter((i) => chosen.includes(i.title));
            if (missing.length === 0) return setOpen(false);
            void run(async () => {
              const batch = pb.createBatch();
              for (const { title, supply } of missing) {
                const values = { needed: true, quiet: true };
                if (supply)
                  batch.collection("supplies").update(supply.id, values);
                else
                  batch.collection("supplies").create({
                    title,
                    note: `für ${meal.title}`,
                    ...values,
                  });
              }
              await batch.send();
            }).then((saved) => saved && setOpen(false));
          }}
        >
          <fieldset className="ticks">
            <legend>Was fehlt?</legend>
            {rest.map(({ title, supply }) => (
              <label className="tick" key={title}>
                <input
                  type="checkbox"
                  name="item"
                  value={title}
                  defaultChecked={!supply}
                />
                {title}
                {supply && " (als Vorrat da)"}
              </label>
            ))}
          </fieldset>
          <div className="buttons">
            <button className="primary">Auf die Einkaufsliste</button>
            <button
              type="button"
              className="link"
              onClick={() => setOpen(false)}
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}
      {!open && rest.length > 0 && (
        <button className="secondary fit" onClick={() => setOpen(true)}>
          Fehlendes einkaufen
        </button>
      )}
    </>
  );
}

function Dishes({
  wg,
  run,
  onPlan,
}: {
  wg: Wg;
  run: Run;
  onPlan: (dish: Dish) => void;
}) {
  return (
    <RecordCard
      title="Lieblingsgerichte"
      collection="dishes"
      rows={wg.dishes}
      fields={DISH}
      run={run}
      nameOf={(d) => d.title}
      add="Gericht hinzufügen"
      empty="Speichert, was allen schmeckt. Beim nächsten Mal sind die Zutaten schon da."
      render={(d) => (
        <>
          <div className="grow">
            <b>{d.title}</b>
            {d.ingredients && (
              <small>{linesOf(d.ingredients).join(", ")}</small>
            )}
            {d.note && <small>{d.note}</small>}
          </div>
          <button
            className="secondary"
            aria-label={`${d.title} einplanen`}
            onClick={() => onPlan(d)}
          >
            Einplanen
          </button>
        </>
      )}
    />
  );
}

export function Meals({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const today = localToday();
  const name = (id: string) => wg.users.find((u) => u.id === id)?.name;
  const [draft, setDraft] = useState<Dish | null>(null);
  const defaults = { day: addDays(today, 1), cook: me.id, eaters: [] };
  return (
    <div className="cards">
      {draft && (
        <Card title={`${draft.title} einplanen`} wide>
          <RecordForm
            key={draft.id}
            fields={MEAL}
            initial={{
              ...defaults,
              title: draft.title,
              ingredients: draft.ingredients,
              note: draft.note,
            }}
            users={wg.users}
            submit="Einplanen"
            onCancel={() => setDraft(null)}
            onSave={async (values) => {
              const saved = await run(() =>
                pb.collection("meals").create(values),
              );
              if (saved) setDraft(null);
              return saved;
            }}
          />
        </Card>
      )}
      <RecordCard
        title="Wer kocht wann?"
        collection="meals"
        rows={wg.meals.filter((m) => m.day >= today)}
        fields={MEAL}
        defaults={defaults}
        users={wg.users}
        run={run}
        nameOf={(m) => m.title}
        add="Essen eintragen"
        empty="Noch nichts geplant."
        render={(m) => {
          const joins = m.eaters.includes(me.id);
          const eaters = m.eaters.map(name).filter(Boolean).join(", ");
          return (
            <div className="grow gap">
              <b>{m.title}</b>
              <small>
                {longDay(m.day)}, {name(m.cook) ?? "Unbekannt"} kocht
                {m.note && ` · ${m.note}`}
              </small>
              <small>
                {eaters ? `Dabei: ${eaters}` : "Noch isst niemand mit"}
              </small>
              <Ingredients meal={m} wg={wg} run={run} />
              <div className="buttons">
                <button
                  className="secondary"
                  aria-pressed={joins}
                  onClick={() =>
                    run(() =>
                      pb.collection("meals").update(m.id, {
                        [joins ? "eaters-" : "eaters+"]: me.id,
                      }),
                    )
                  }
                >
                  {joins ? "Doch nicht" : "Ich esse mit"}
                </button>
                {!wg.dishes.some((d) => same(d.title, m.title)) && (
                  <button
                    className="link"
                    onClick={() =>
                      run(() =>
                        pb.collection("dishes").create({
                          title: m.title,
                          ingredients: m.ingredients,
                          note: m.note,
                        }),
                      )
                    }
                  >
                    Als Lieblingsgericht merken
                  </button>
                )}
              </div>
            </div>
          );
        }}
      />
      <Dishes
        wg={wg}
        run={run}
        onPlan={(dish) => {
          setDraft(dish);
          window.scrollTo(0, 0);
        }}
      />
    </div>
  );
}
