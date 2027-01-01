import { pb } from "./api";
import { Cards } from "./Cards";
import { type Field, RecordCard } from "./forms";
import { AddPhotos, PhotoList } from "./Photos";
import type { Run, Wg } from "./useWg";

const MAX_PHOTOS = 3;
const STASH: Field[] = [
  {
    name: "title",
    label: "Was?",
    required: true,
    max: 100,
    placeholder: "z. B. Gelbe Säcke",
  },
  {
    name: "place",
    label: "Wo liegt es?",
    required: true,
    max: 200,
    placeholder: "z. B. unter der Spüle",
  },
  {
    name: "later",
    label: "Wohin kommt es danach? (optional)",
    max: 200,
    placeholder: "z. B. volle in die Garage, bis sie abgeholt werden",
  },
  { name: "note", label: "Notiz (optional)", type: "area", max: 500 },
];

/** Where things are kept, so nobody has to ask */
export function Stashes({ wg, run }: { wg: Wg; run: Run }) {
  return (
    <Cards>
      <RecordCard
        title="Wo ist was?"
        collection="stashes"
        rows={wg.stashes}
        fields={STASH}
        run={run}
        nameOf={(s) => s.title}
        add="Ort festlegen"
        empty="Gelbe Säcke, Putzmittel, Werkzeug: Haltet fest, wo etwas liegt und wohin es danach kommt."
        render={(s) => (
          <div className="grow gap">
            <b>{s.title}</b>
            <span>{s.place}</span>
            {s.later && <span>Danach: {s.later}</span>}
            {s.note && <small className="lines">{s.note}</small>}
            <PhotoList
              record={s}
              title={s.title}
              onDelete={(photo) =>
                run(() =>
                  pb.collection("stashes").update(s.id, { "photos-": [photo] }),
                )
              }
            />
            <div className="buttons">
              <AddPhotos record={s} max={MAX_PHOTOS} run={run} />
            </div>
          </div>
        )}
      >
        {wg.stashes.length > 0 && (
          <p className="muted">Auch die Suche oben findet jeden Eintrag.</p>
        )}
      </RecordCard>
    </Cards>
  );
}
