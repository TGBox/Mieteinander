import { useState } from "react";
import { type Place, PLACE_KINDS, type PlaceKind } from "../../shared/places";
import { Cards } from "./Cards";
import { feedOf } from "./api";
import { type Field, RecordCard } from "./forms";
import { Phone } from "./Phone";
import { Card, when } from "./ui";
import type { Run, Wg } from "./useWg";

const SHORT_COUNT = 12;
const OWN: Field[] = [
  {
    name: "name",
    label: "Name",
    required: true,
    max: 100,
    placeholder: "z. B. Lieblingspizzeria",
  },
  {
    name: "kind",
    label: "Art",
    type: "choice",
    options: PLACE_KINDS.map(({ kind, label }) => [kind, label]),
  },
  { name: "phone", label: "Telefon (optional)", type: "tel", max: 40 },
  {
    name: "website",
    label: "Website (optional)",
    type: "url",
    placeholder: "https://",
  },
  {
    name: "note",
    label: "Notiz (optional)",
    max: 300,
    placeholder: "z. B. liefert bis 23 Uhr, Mindestbestellwert 15 €",
  },
];

const labelOf = (kind: PlaceKind) =>
  PLACE_KINDS.find((k) => k.kind === kind)?.label ?? kind;
const far = (metres: number) =>
  metres < 1000
    ? `${Math.round(metres / 50) * 50} m`
    : `${(metres / 1000).toFixed(1).replace(".", ",")} km`;

const Website = ({ url }: { url: string }) => (
  <a href={url} target="_blank" rel="noreferrer">
    Website
  </a>
);

function PlaceRow({ place }: { place: Place }) {
  return (
    <div className="row top">
      <div className="grow">
        <b>{place.name}</b>
        {place.address && <small>{place.address}</small>}
        {place.hours && <small>{place.hours}</small>}
        <span className="links">
          {place.phone && <Phone number={place.phone} />}
          {place.website && <Website url={place.website} />}
          <a href={place.map} target="_blank" rel="noreferrer">
            Karte
          </a>
        </span>
      </div>
      <small>{far(place.distance)}</small>
    </div>
  );
}

function Surroundings({ wg }: { wg: Wg }) {
  const [kind, setKind] = useState<PlaceKind>("delivery");
  const [all, setAll] = useState(false);
  const feed = feedOf(wg.feeds, "places");
  if (!feed)
    return (
      <Card title="Rund um die Wohnung">
        <p className="muted">
          {wg.household[0]?.address
            ? "Der Server sucht die Umgebung gerade ab. Das dauert etwa eine Minute."
            : "Tragt zuerst eure Anschrift ein, dann sucht der Server die Umgebung ab."}
        </p>
        {!wg.household[0]?.address && <a href="#infos">Zur Anschrift</a>}
      </Card>
    );
  const { places, exact } = feed.data;
  const found = places.filter((p) => p.kinds.includes(kind));
  return (
    <Card title="Rund um die Wohnung">
      <div className="choices" role="group" aria-label="Was suchst du?">
        {PLACE_KINDS.map((k) => (
          <button
            key={k.kind}
            aria-pressed={k.kind === kind}
            onClick={() => {
              setKind(k.kind);
              setAll(false);
            }}
          >
            {k.label}
          </button>
        ))}
      </div>
      {found.length === 0 && (
        <p className="muted">Hier ist in der Karte nichts eingetragen.</p>
      )}
      <div className="entries">
        {found.slice(0, all ? undefined : SHORT_COUNT).map((p) => (
          <PlaceRow key={p.id} place={p} />
        ))}
      </div>
      {!all && found.length > SHORT_COUNT && (
        <button className="secondary" onClick={() => setAll(true)}>
          Alle {found.length} anzeigen
        </button>
      )}
      <p className="muted">
        {exact
          ? "Entfernungen sind Luftlinie ab der Mitte eurer Straße."
          : "Eure Straße steht nicht in der Karte, deshalb zählen Entfernungen ab der Mitte eurer Postleitzahl."}{" "}
        Angaben können veraltet sein. Stand {when(feed.fetched)}, ©{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap-Mitwirkende
        </a>
      </p>
    </Card>
  );
}

export function Nearby({ wg, run }: { wg: Wg; run: Run }) {
  return (
    <Cards>
      <Surroundings wg={wg} />
      <RecordCard
        title="Unsere Favoriten"
        collection="places"
        rows={wg.places}
        fields={OWN}
        defaults={{ kind: "delivery" }}
        run={run}
        nameOf={(p) => p.name}
        add="Favorit eintragen"
        empty="Hier sammelt ihr, wo ihr gern bestellt oder hingeht, auch wenn es in der Karte fehlt."
        render={(p) => (
          <div className="grow">
            <b>{p.name}</b>
            <small>
              {[labelOf(p.kind), p.note].filter(Boolean).join(" · ")}
            </small>
            {(p.phone || p.website) && (
              <span className="links">
                {p.phone && <Phone number={p.phone} />}
                {p.website && <Website url={p.website} />}
              </span>
            )}
          </div>
        )}
      />
    </Cards>
  );
}
