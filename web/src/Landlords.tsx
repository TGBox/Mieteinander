import { formatAddress } from "../../shared/address";
import { type Field, RecordCard } from "./forms";
import { Phone } from "./Phone";
import type { Run, Wg } from "./useWg";

const LANDLORD: Field[] = [
  { name: "name", label: "Name", required: true, max: 100 },
  { name: "company", label: "Firma oder Hausverwaltung (optional)", max: 100 },
  { name: "phone", label: "Telefon", type: "tel", max: 40 },
  { name: "mobile", label: "Handy", type: "tel", max: 40 },
  { name: "email", label: "E-Mail", type: "email", max: 200 },
  { name: "street", label: "Straße", max: 80 },
  { name: "house_number", label: "Hausnummer", max: 10 },
  { name: "address_extra", label: "Adresszusatz (optional)", max: 80 },
  { name: "zip", label: "PLZ", max: 10 },
  { name: "city", label: "Ort", max: 60 },
  {
    name: "note",
    label: "Notiz (optional)",
    type: "area",
    max: 500,
    placeholder: "z. B. am besten vormittags anrufen",
  },
];

export function Landlords({ wg, run }: { wg: Wg; run: Run }) {
  return (
    <RecordCard
      title="Vermieterin oder Vermieter"
      collection="landlords"
      rows={wg.landlords}
      fields={LANDLORD}
      run={run}
      nameOf={(l) => l.name}
      add={wg.landlords.length ? "Weiteren Kontakt hinzufügen" : "Eintragen"}
      empty="Name, Telefon, E-Mail und Anschrift, damit alle sie im Ernstfall finden."
      render={(l) => (
        <div className="grow gap">
          <b>{l.name}</b>
          {l.company && <small>{l.company}</small>}
          {l.phone && (
            <span>
              Telefon: <Phone number={l.phone} />
            </span>
          )}
          {l.mobile && (
            <span>
              Handy: <Phone number={l.mobile} />
            </span>
          )}
          {l.email && <a href={`mailto:${l.email}`}>{l.email}</a>}
          {(l.street || l.city) && (
            <span className="lines">{formatAddress(l)}</span>
          )}
          {l.note && <small className="lines">{l.note}</small>}
        </div>
      )}
    />
  );
}
