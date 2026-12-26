import type { ChangeEvent } from "react";
import { type Damage, Hint, pb } from "./api";
import { type Field, RecordCard } from "./forms";
import { toPhoto } from "./image";
import { DeleteButton, shortDay, when } from "./ui";
import type { Run, Wg } from "./useWg";

const STATUS: [Damage["status"], string][] = [
  ["open", "Noch nicht gemeldet"],
  ["reported", "Vermieter ist informiert"],
  ["repair", "Reparatur ist geplant"],
  ["done", "Behoben"],
];
const MAX_PHOTOS = 6;

const DAMAGE: Field[] = [
  {
    name: "title",
    label: "Was ist kaputt?",
    required: true,
    max: 100,
    placeholder: "z. B. Heizung im Bad bleibt kalt",
  },
  {
    name: "description",
    label: "Beschreibung (optional)",
    type: "area",
    max: 1000,
  },
];
const REPORTED: Field = {
  name: "reported_on",
  label: "Vermieter informiert am",
  type: "date",
};
const NEWS: Field[] = [
  {
    name: "title",
    label: "Worum geht es?",
    required: true,
    max: 100,
    placeholder: "z. B. Zählerablesung",
  },
  { name: "text", label: "Nachricht (optional)", type: "area", max: 1000 },
  { name: "day", label: "Termin (optional)", type: "date" },
];

function DamageRow({
  damage: d,
  wg,
  run,
}: {
  damage: Damage;
  wg: Wg;
  run: Run;
}) {
  const update = (values: Record<string, unknown> | FormData) =>
    run(() => pb.collection("damages").update(d.id, values));

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    if (files.length === 0) return;
    await run(async () => {
      if (d.photos.length + files.length > MAX_PHOTOS)
        throw new Hint(`Pro Schaden passen höchstens ${MAX_PHOTOS} Fotos.`);
      const values = new FormData();
      for (const file of files)
        values.append("photos+", await toPhoto(file), "foto.jpg");
      await pb.collection("damages").update(d.id, values);
    });
    input.value = "";
  }

  return (
    <div className="grow gap">
      <b className={d.status === "done" ? "struck" : ""}>{d.title}</b>
      {d.description && <small className="lines">{d.description}</small>}
      <small>
        {wg.users.find((u) => u.id === d.created_by)?.name ?? "Unbekannt"},{" "}
        {when(d.created)}
        {d.reported_on &&
          ` · Vermieter informiert am ${shortDay(d.reported_on)}`}
      </small>
      {d.photos.length > 0 && (
        <div className="photos">
          {d.photos.map((photo, i) => (
            <div key={photo}>
              <a
                href={pb.files.getURL(d, photo)}
                target="_blank"
                rel="noreferrer"
              >
                <img
                  src={pb.files.getURL(d, photo, { thumb: "160x160" })}
                  alt={`Foto ${i + 1} zu ${d.title}`}
                />
              </a>
              <DeleteButton
                what={`Foto ${i + 1}`}
                onDelete={() => update({ "photos-": [photo] })}
              />
            </div>
          ))}
        </div>
      )}
      <div className="buttons">
        <select
          aria-label={`Stand von ${d.title}`}
          value={d.status}
          onChange={(e) => update({ status: e.target.value })}
        >
          {STATUS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {d.photos.length < MAX_PHOTOS && (
          <label className="secondary file">
            Foto hinzufügen
            <input type="file" accept="image/*" multiple onChange={addPhotos} />
          </label>
        )}
      </div>
    </div>
  );
}

export function Flat({ wg, run }: { wg: Wg; run: Run }) {
  const damages = [
    ...wg.damages.filter((d) => d.status !== "done"),
    ...wg.damages.filter((d) => d.status === "done"),
  ];
  return (
    <div className="cards">
      <RecordCard
        title="Schäden"
        collection="damages"
        rows={damages}
        fields={DAMAGE}
        editFields={(d) =>
          d.status === "open" ? DAMAGE : [...DAMAGE, REPORTED]
        }
        run={run}
        nameOf={(d) => d.title}
        add="Schaden melden"
        empty="Nichts kaputt. Wenn doch, haltet es hier mit Foto fest."
        render={(d) => <DamageRow damage={d} wg={wg} run={run} />}
      >
        <p className="muted">
          Die App schreibt dem Vermieter nicht selbst. Stellt den Stand um,
          sobald ihr ihn informiert habt. Fotos fügst du nach dem Speichern
          hinzu.
        </p>
      </RecordCard>
      <RecordCard
        title="Vom Vermieter"
        collection="landlord_news"
        rows={wg.landlordNews}
        fields={NEWS}
        run={run}
        nameOf={(n) => n.title}
        add="Meldung eintragen"
        empty="Hier tragt ihr ein, was der Vermieter mitteilt und alle wissen sollten."
        render={(n) => (
          <div className="grow">
            <b>
              {n.title}
              {n.day && <span className="tag">{shortDay(n.day)}</span>}
            </b>
            {n.text && <small className="lines">{n.text}</small>}
            <small>
              Eingetragen von{" "}
              {wg.users.find((u) => u.id === n.created_by)?.name ?? "Unbekannt"}
              , {when(n.created)}
            </small>
          </div>
        )}
      />
    </div>
  );
}
