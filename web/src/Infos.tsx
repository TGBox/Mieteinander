import { HABITS, type Habit } from "../../shared/food";
import { Cards } from "./Cards";
import { type Field, RecordCard } from "./forms";
import { Address, Wifi } from "./Household";
import { GuestAccess } from "./Guest";
import { Landlords } from "./Landlords";
import { Phone } from "./Phone";
import { dietsOf } from "./Servings";
import { Avatar, Card, fullDay } from "./ui";
import type { Run, Wg } from "./useWg";
import { Waste } from "./Waste";

const CONTACT: Field[] = [
  { name: "name", label: "Name", required: true, max: 80 },
  { name: "phone", label: "Nummer", type: "tel", required: true, max: 40 },
  {
    name: "note",
    label: "Notiz",
    max: 200,
    placeholder: "z. B. Hausverwaltung, Mo bis Fr",
  },
  { name: "emergency", label: "Im Notfall wichtig", type: "check" },
];
const FACT: Field[] = [
  {
    name: "label",
    label: "Was?",
    required: true,
    max: 80,
    placeholder: "z. B. Stromzähler, Kundennummer Internet",
  },
  { name: "value", label: "Wert", type: "area", required: true, max: 500 },
];
const habit = (key: Habit) => HABITS.find(([k]) => k === key)![1].toLowerCase();

function PeopleData({ wg }: { wg: Wg }) {
  return (
    <Card title="Mitbewohner erreichen">
      {wg.users.map((u) => (
        <div className="row top" key={u.id}>
          <Avatar user={u} />
          <div className="grow">
            <b>{u.name}</b>
            {u.phone && <Phone number={u.phone} />}
            {u.birthday && <small>Geburtstag: {fullDay(u.birthday)}</small>}
            {(u.emergency_name || u.emergency_phone) && (
              <small>
                Im Notfall: {u.emergency_name}{" "}
                {u.emergency_phone && <Phone number={u.emergency_phone} />}
              </small>
            )}
            {dietsOf(u) && <small>Essen: {dietsOf(u)}</small>}
            {u.smokes && <small>Raucht: {habit(u.smokes)}</small>}
            {u.drinks && <small>Trinkt Alkohol: {habit(u.drinks)}</small>}
            {u.about && <small className="lines">{u.about}</small>}
          </div>
        </div>
      ))}
      <p className="muted">
        Deine eigenen Angaben änderst du in <a href="#konto">deinem Konto</a>.
      </p>
    </Card>
  );
}

export function Infos({ wg, run }: { wg: Wg; run: Run }) {
  const home = wg.household[0];
  return (
    <Cards>
      <RecordCard
        title="Wichtige Nummern"
        collection="contacts"
        rows={wg.contacts}
        fields={CONTACT}
        run={run}
        nameOf={(c) => c.name}
        add="Nummer hinzufügen"
        empty="Noch keine Nummern."
        render={(c) => (
          <div className="grow">
            <b>
              {c.name}
              {c.emergency && <span className="tag">Notfall</span>}
            </b>
            <Phone number={c.phone} />
            {c.note && <small>{c.note}</small>}
          </div>
        )}
      />
      <Landlords wg={wg} run={run} />
      <Waste wg={wg} run={run} />
      {home && <Address home={home} run={run} />}
      {home && <Wifi home={home} run={run} />}
      <GuestAccess wg={wg} run={run} />
      <RecordCard
        title="Wichtige Werte"
        collection="facts"
        rows={wg.facts}
        fields={FACT}
        run={run}
        nameOf={(f) => f.label}
        add="Wert hinzufügen"
        empty="Zum Beispiel Zählernummern, Vertragsnummern oder die IBAN für die Miete."
        render={(f) => (
          <div className="grow">
            <small>{f.label}</small>
            <b className="lines">{f.value}</b>
          </div>
        )}
      />
      <PeopleData wg={wg} />
    </Cards>
  );
}
