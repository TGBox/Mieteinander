import { type FormEvent, useState } from "react";
import { renderSVG } from "uqr";
import { ADDRESS_FIELDS, splitAddress } from "../../shared/address";
import { type Security, wifiText } from "../../shared/wifi";
import { type Household as Home, HOUSEHOLD, pb } from "./api";
import { RecordForm } from "./forms";
import { Card, DeleteButton } from "./ui";
import type { Run } from "./useWg";

const update = (values: Partial<Home>) =>
  pb.collection("household").update(HOUSEHOLD, values);

export const Qr = ({ text, label }: { text: string; label: string }) => (
  <div
    className="qr"
    role="img"
    aria-label={label}
    dangerouslySetInnerHTML={{ __html: renderSVG(text) }}
  />
);

export function Rules({ home, run }: { home: Home; run: Run }) {
  const [editing, setEditing] = useState(false);
  return (
    <Card title="Hausregeln">
      {editing ? (
        <RecordForm
          fields={[
            {
              name: "rules",
              label: "Regeln, eine pro Zeile",
              type: "area",
              max: 3000,
              placeholder: "Ab 22 Uhr ist Ruhe\nSchuhe bitte im Flur ausziehen",
            },
          ]}
          initial={home}
          onCancel={() => setEditing(false)}
          onSave={async (values) => {
            const saved = await run(() => update(values));
            if (saved) setEditing(false);
            return saved;
          }}
        />
      ) : (
        <>
          <p className={home.rules ? "lines" : "muted"}>
            {home.rules ||
              "Noch keine Regeln. Auch Gäste sehen sie, wenn ihr ihnen einen Gästezugang gebt."}
          </p>
          <button className="secondary" onClick={() => setEditing(true)}>
            {home.rules ? "Regeln ändern" : "Regeln aufschreiben"}
          </button>
        </>
      )}
    </Card>
  );
}

function AddressForm({
  home,
  run,
  onDone,
}: {
  home: Home;
  run: Run;
  onDone: () => void;
}) {
  // An address from before there were fields is taken apart as a suggestion
  const known = ADDRESS_FIELDS.some((field) => home[field])
    ? home
    : splitAddress(home.address);
  return (
    <form
      className="inset"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const values = Object.fromEntries(
          ADDRESS_FIELDS.map((f) => [f, String(form.get(f)).trim()]),
        );
        void run(() => update(values)).then((saved) => saved && onDone());
      }}
    >
      <div className="address-line">
        <label>
          Straße
          <input
            name="street"
            required
            maxLength={80}
            defaultValue={known.street}
          />
        </label>
        <label>
          Nr.
          <input
            name="house_number"
            required
            maxLength={10}
            defaultValue={known.house_number}
          />
        </label>
      </div>
      <label>
        Zusatz (optional)
        <input
          name="address_extra"
          maxLength={80}
          placeholder="z. B. 2. Stock links, Hinterhaus"
          defaultValue={known.address_extra}
        />
      </label>
      <div className="address-line place">
        <label>
          PLZ
          <input
            name="zip"
            required
            inputMode="numeric"
            pattern="[0-9]{5}"
            maxLength={5}
            title="Fünf Ziffern"
            defaultValue={known.zip}
          />
        </label>
        <label>
          Ort
          <input
            name="city"
            required
            maxLength={60}
            defaultValue={known.city}
          />
        </label>
      </div>
      <div className="buttons">
        <button className="primary">Speichern</button>
        <button type="button" className="link" onClick={onDone}>
          Abbrechen
        </button>
        {home.address && (
          <DeleteButton
            what="Anschrift"
            onDelete={() =>
              run(() =>
                update({
                  address: "",
                  ...Object.fromEntries(ADDRESS_FIELDS.map((f) => [f, ""])),
                }),
              ).then((saved) => saved && onDone())
            }
          />
        )}
      </div>
    </form>
  );
}

export function Address({ home, run }: { home: Home; run: Run }) {
  const [editing, setEditing] = useState(false);
  return (
    <Card title="Unsere Anschrift">
      {home.address && !editing && (
        <p className="address lines">{home.address}</p>
      )}
      {editing ? (
        <AddressForm home={home} run={run} onDone={() => setEditing(false)} />
      ) : (
        <button className="secondary" onClick={() => setEditing(true)}>
          {home.address ? "Anschrift ändern" : "Anschrift eintragen"}
        </button>
      )}
    </Card>
  );
}

export function Wifi({ home, run }: { home: Home; run: Run }) {
  const [editing, setEditing] = useState(false);
  const [visible, setVisible] = useState(false);
  const { wifi_name, wifi_password, wifi_security } = home;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved = await run(() =>
      update({
        wifi_name: String(form.get("name")),
        wifi_password: String(form.get("password")),
        wifi_security: form.get("security") as Security,
      }),
    );
    if (saved) setEditing(false);
  }

  return (
    <Card title="WLAN">
      {wifi_name && !editing && (
        <>
          <Qr
            label={`QR-Code für das WLAN ${wifi_name}`}
            text={wifiText(wifi_name, wifi_password, wifi_security)}
          />
          <p className="muted center">
            Mit der Handykamera scannen und verbinden.
          </p>
          <dl>
            <dt>Netz</dt>
            <dd>{wifi_name}</dd>
            {wifi_security !== "nopass" && (
              <>
                <dt>Passwort</dt>
                <dd>
                  {visible ? <code>{wifi_password}</code> : "••••••••"}{" "}
                  <button className="link" onClick={() => setVisible(!visible)}>
                    {visible ? "Verbergen" : "Anzeigen"}
                  </button>
                </dd>
              </>
            )}
          </dl>
        </>
      )}
      {editing ? (
        <form className="inset" onSubmit={save}>
          <label>
            Name des WLANs
            <input
              name="name"
              required
              maxLength={32}
              defaultValue={wifi_name}
              autoComplete="off"
            />
          </label>
          <label>
            Passwort
            <input
              name="password"
              maxLength={63}
              defaultValue={wifi_password}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label>
            Verschlüsselung
            <select name="security" defaultValue={wifi_security}>
              <option value="WPA">WPA, WPA2 oder WPA3 (üblich)</option>
              <option value="WEP">WEP (sehr alt)</option>
              <option value="nopass">Ohne Passwort</option>
            </select>
          </label>
          <div className="buttons">
            <button className="primary">Speichern</button>
            <button
              type="button"
              className="link"
              onClick={() => setEditing(false)}
            >
              Abbrechen
            </button>
          </div>
        </form>
      ) : (
        <button className="secondary" onClick={() => setEditing(true)}>
          {wifi_name ? "WLAN ändern" : "WLAN eintragen"}
        </button>
      )}
    </Card>
  );
}
