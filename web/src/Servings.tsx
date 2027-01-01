import { useState } from "react";
import { addDays, localToday } from "../../shared/dates";
import {
  dietLabel,
  FOOD_LABELS,
  foodLabel,
  foodWarning,
  shownLabels,
} from "../../shared/food";
import { linesOf } from "../../shared/lists";
import { Cards } from "./Cards";
import { pb, type Serving, type User } from "./api";
import { type Field, RecordForm } from "./forms";
import { INGREDIENTS } from "./Meals";
import { AddPhotos, PhotoList } from "./Photos";
import { Avatar, Card, DeleteButton, when } from "./ui";
import type { Run, Wg } from "./useWg";

const MAX_PHOTOS = 3;
const MAX_PORTIONS = 8;
const FIELDS: Field[] = [
  {
    name: "title",
    label: "Was hast du gekocht?",
    required: true,
    max: 100,
    placeholder: "z. B. Linsencurry",
  },
  {
    name: "labels",
    label: "Kennzeichnung (optional)",
    type: "many",
    options: FOOD_LABELS,
  },
  INGREDIENTS,
  {
    name: "portions",
    label: "Für wie viele andere reicht es?",
    type: "pick",
    options: [
      [0, "Keine Angabe"],
      ...Array.from({ length: MAX_PORTIONS }, (_, i): [number, string] => [
        i + 1,
        String(i + 1),
      ]),
    ],
  },
  {
    name: "note",
    label: "Notiz (optional)",
    max: 300,
    placeholder: "z. B. steht auf dem Herd, wir essen um 19 Uhr",
  },
];
const PHOTOS: Field = {
  name: "photos",
  label: `Bilder (optional, bis zu ${MAX_PHOTOS})`,
  type: "photos",
  max: MAX_PHOTOS,
};

/** Still worth asking for. Nobody has to tidy up what was forgotten. */
export const isFresh = (serving: Serving) =>
  !serving.done &&
  localToday(new Date(serving.created)) >= addDays(localToday(), -1);
export const isFull = (serving: Serving) =>
  serving.portions > 0 && serving.eaters.length >= serving.portions;

export const dietsOf = (user: User) =>
  [...user.diets.map(dietLabel), user.diet_note].filter(Boolean).join(", ");

function Labels({ serving }: { serving: Serving }) {
  const labels = shownLabels(serving.labels);
  if (labels.length === 0) return null;
  return (
    <div className="links">
      {labels.map((label) => (
        <span className="chip" key={label}>
          {foodLabel(label)}
        </span>
      ))}
    </div>
  );
}

function NewServing({
  wg,
  run,
  onDone,
}: {
  wg: Wg;
  run: Run;
  onDone: () => void;
}) {
  const [dishId, setDishId] = useState("");
  const dish = wg.dishes.find((d) => d.id === dishId);
  return (
    <div className="inset">
      {wg.dishes.length > 0 && (
        <label>
          Aus einem Rezept übernehmen (optional)
          <select value={dishId} onChange={(e) => setDishId(e.target.value)}>
            <option value="">Kein Rezept</option>
            {wg.dishes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {dish?.private && (
        <p className="muted">
          Titel und Zutaten sehen dann alle. Das Rezept selbst bleibt privat.
        </p>
      )}
      <RecordForm
        // A new recipe fills the form again
        key={dishId}
        className=""
        fields={[...FIELDS, PHOTOS]}
        initial={dish && { title: dish.title, ingredients: dish.ingredients }}
        submit="Den anderen sagen"
        message="Die anderen wissen Bescheid"
        onCancel={onDone}
        onSave={async (values) => {
          const saved = await run(() =>
            pb.collection("servings").create({ ...values, dish: dishId }),
          );
          if (saved) onDone();
          return saved;
        }}
      />
    </div>
  );
}

function ServingCard({
  serving: s,
  wg,
  me,
  run,
}: {
  serving: Serving;
  wg: Wg;
  me: User;
  run: Run;
}) {
  const [editing, setEditing] = useState(false);
  const cook = wg.users.find((u) => u.id === s.cook);
  const mine = s.cook === me.id;
  const joins = s.eaters.includes(me.id);
  const eaters = s.eaters
    .map((id) => wg.users.find((u) => u.id === id)?.name)
    .filter(Boolean)
    .join(", ");
  const left = s.portions - s.eaters.length;
  const fresh = isFresh(s);
  const warning = !mine && fresh && foodWarning(me.diets, s.labels);
  const recipe = wg.dishes.find((d) => d.id === s.dish);
  const update = (values: Record<string, unknown>) =>
    run(() => pb.collection("servings").update(s.id, values));

  return (
    <Card title={s.title}>
      <div className="row">
        <Avatar user={cook} />
        <div className="grow">
          <b>{mine ? "Du hast" : `${cook?.name ?? "Jemand"} hat`} gekocht</b>
          <small>{when(s.created)}</small>
        </div>
        {fresh && s.portions > 0 && (
          <span className={`chip ${left > 0 ? "good" : ""}`}>
            {left > 0 ? `Noch ${left} frei` : "Alles vergeben"}
          </span>
        )}
      </div>
      {editing ? (
        <RecordForm
          fields={FIELDS}
          initial={s}
          onCancel={() => setEditing(false)}
          onSave={async (values) => {
            const saved = await update(values);
            if (saved) setEditing(false);
            return saved;
          }}
        />
      ) : (
        <>
          <Labels serving={s} />
          {s.note && <p>{s.note}</p>}
          {warning && (
            <p>
              <b>{warning}</b>
            </p>
          )}
          <PhotoList
            record={s}
            title={s.title}
            onDelete={
              mine ? (photo) => update({ "photos-": photo }) : undefined
            }
          />
          {s.ingredients && (
            <details>
              <summary>Zutaten</summary>
              <ul>
                {linesOf(s.ingredients).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          )}
          {recipe && (
            <small>
              Nach dem Rezept <a href="#rezepte">{recipe.title}</a>
            </small>
          )}
        </>
      )}
      <small>
        {eaters ? `Mitessen: ${eaters}` : "Noch hat niemand zugesagt"}
      </small>
      <div className="buttons">
        {!mine && fresh && (joins || !isFull(s)) && (
          <button
            className={joins ? "secondary" : "primary"}
            onClick={() => update({ [joins ? "eaters-" : "eaters+"]: me.id })}
          >
            {joins ? "Doch nicht" : "Ich esse mit"}
          </button>
        )}
        {mine && fresh && (
          <button
            className="secondary"
            onClick={() => update({ done: true })}
            aria-label={`${s.title} ist aufgegessen`}
          >
            Ist aufgegessen
          </button>
        )}
        {mine && !editing && (
          <>
            <AddPhotos record={s} max={MAX_PHOTOS} run={run} />
            <button
              className="link"
              aria-label={`${s.title} ändern`}
              onClick={() => setEditing(true)}
            >
              Ändern
            </button>
            <DeleteButton
              what={s.title}
              onDelete={() => run(() => pb.collection("servings").delete(s.id))}
            />
          </>
        )}
      </div>
    </Card>
  );
}

/** What the others eat, so that the cook can think of it */
function Diets({ wg }: { wg: Wg }) {
  const people = wg.users.filter(dietsOf);
  return (
    <Card title="Wer isst was?">
      {people.map((u) => (
        <div className="row" key={u.id}>
          <Avatar user={u} />
          <div className="grow">
            <b>{u.name}</b>
            <small>{dietsOf(u)}</small>
          </div>
        </div>
      ))}
      <p className="muted">
        {people.length === 0 && "Noch hat niemand etwas angegeben. "}
        Was du isst oder nicht verträgst, trägst du in{" "}
        <a href="#konto">deinem Konto</a> ein.
      </p>
    </Card>
  );
}

export function Servings({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [adding, setAdding] = useState(false);
  const fresh = wg.servings.filter(isFresh);
  const past = wg.servings.filter((s) => !isFresh(s));
  const cards = (servings: Serving[]) =>
    servings.map((s) => (
      <ServingCard key={s.id} serving={s} wg={wg} me={me} run={run} />
    ));
  return (
    <>
      <Cards>
        <Card title="Essen ist fertig">
          {fresh.length === 0 && !adding && (
            <p className="muted">
              Gerade gibt es nichts zum Mitessen. Hast du gekocht? Dann sag den
              anderen Bescheid.
            </p>
          )}
          {adding ? (
            <NewServing wg={wg} run={run} onDone={() => setAdding(false)} />
          ) : (
            <button className="primary" onClick={() => setAdding(true)}>
              Ich habe gekocht
            </button>
          )}
        </Card>
        {cards(fresh)}
        <Diets wg={wg} />
      </Cards>
      {past.length > 0 && (
        <details>
          <summary>Zuletzt gekocht ({past.length})</summary>
          <Cards>{cards(past)}</Cards>
        </details>
      )}
    </>
  );
}
