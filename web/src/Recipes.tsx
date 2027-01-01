import { useState } from "react";
import { addDays, localToday } from "../../shared/dates";
import { linesOf } from "../../shared/lists";
import { Cards } from "./Cards";
import { type Dish, pb, type User } from "./api";
import { type Field, RecordCard, RecordForm } from "./forms";
import { INGREDIENTS, MEAL } from "./Meals";
import { Card } from "./ui";
import type { Run, Wg } from "./useWg";

const DISH: Field[] = [
  { name: "title", label: "Gericht", required: true, max: 100 },
  INGREDIENTS,
  {
    name: "steps",
    label: "Zubereitung (optional)",
    type: "area",
    max: 5000,
  },
  { name: "note", label: "Notiz oder Link zum Rezept (optional)", max: 300 },
];
const PRIVATE: Field = {
  name: "private",
  label: "Nur für mich sichtbar",
  type: "check",
};

const isLink = (text: string) => /^https?:\/\/\S+$/.test(text);

export function Recipes({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [planned, setPlanned] = useState<Dish | null>(null);
  const likes = (d: Dish) => d.fans.includes(me.id);
  const rows = [
    ...wg.dishes.filter(likes),
    ...(onlyFavorites ? [] : wg.dishes.filter((d) => !likes(d))),
  ];
  const nameOf = (id: string) => wg.users.find((u) => u.id === id)?.name;
  return (
    <Cards>
      {planned && (
        <Card title={`${planned.title} einplanen`} wide>
          <RecordForm
            key={planned.id}
            fields={MEAL}
            initial={{
              day: addDays(localToday(), 1),
              cook: me.id,
              title: planned.title,
              ingredients: planned.ingredients,
              note: planned.note,
            }}
            users={wg.users}
            submit="Einplanen"
            onCancel={() => setPlanned(null)}
            onSave={async (values) => {
              const saved = await run(() =>
                pb.collection("meals").create(values),
              );
              if (saved) {
                setPlanned(null);
                window.location.hash = "kochen";
              }
              return saved;
            }}
          />
          {planned.private && (
            <p className="muted">
              Im Kochplan sehen alle den Titel, die Zutaten und die Notiz. Das
              Rezept selbst bleibt privat.
            </p>
          )}
        </Card>
      )}
      <RecordCard
        title="Rezepte"
        collection="dishes"
        rows={rows}
        fields={[...DISH, PRIVATE]}
        // Only the author can hide a recipe
        editFields={(d) => (d.created_by === me.id ? [...DISH, PRIVATE] : DISH)}
        run={run}
        nameOf={(d) => d.title}
        add="Rezept hinzufügen"
        empty={
          onlyFavorites
            ? "Du hast noch keine Favoriten."
            : "Speichert, was euch schmeckt. Beim Einplanen sind die Zutaten schon da."
        }
        render={(d) => {
          const others = d.fans.filter((id) => id !== me.id).map(nameOf);
          return (
            <div className="grow gap">
              <b>
                {d.title}
                {d.private && <span className="tag">Nur für dich</span>}
              </b>
              <small>
                {[
                  !d.private && d.created_by && `Von ${nameOf(d.created_by)}`,
                  others.length > 0 &&
                    `Favorit von ${others.filter(Boolean).join(", ")}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              {d.note &&
                (isLink(d.note) ? (
                  <a href={d.note} target="_blank" rel="noreferrer">
                    Zum Rezept
                  </a>
                ) : (
                  <small>{d.note}</small>
                ))}
              {(d.ingredients || d.steps) && (
                <details>
                  <summary>Zutaten und Zubereitung</summary>
                  {d.ingredients && (
                    <ul>
                      {linesOf(d.ingredients).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                  {d.steps && <p className="lines">{d.steps}</p>}
                </details>
              )}
              <div className="buttons">
                <button
                  className="secondary"
                  aria-pressed={likes(d)}
                  aria-label={`${d.title} ist ein Favorit`}
                  onClick={() =>
                    run(() =>
                      pb.collection("dishes").update(d.id, {
                        [likes(d) ? "fans-" : "fans+"]: me.id,
                      }),
                    )
                  }
                >
                  {likes(d) ? "★ Favorit" : "☆ Favorit"}
                </button>
                <button
                  className="secondary"
                  aria-label={`${d.title} einplanen`}
                  onClick={() => {
                    setPlanned(d);
                    window.scrollTo(0, 0);
                  }}
                >
                  Einplanen
                </button>
              </div>
            </div>
          );
        }}
      >
        {wg.dishes.some(likes) && (
          <label className="tick">
            <input
              type="checkbox"
              checked={onlyFavorites}
              onChange={(e) => setOnlyFavorites(e.target.checked)}
            />
            Nur meine Favoriten zeigen
          </label>
        )}
      </RecordCard>
    </Cards>
  );
}
