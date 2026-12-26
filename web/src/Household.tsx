import { type FormEvent, useState } from "react";
import { renderSVG } from "uqr";
import { type Security, wifiText } from "../../shared/wifi";
import { type Household as Home, HOUSEHOLD, pb } from "./api";
import { RecordForm } from "./forms";
import { Card } from "./ui";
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

export function Address({ home, run }: { home: Home; run: Run }) {
  const [editing, setEditing] = useState(false);
  return (
    <Card title="Unsere Adresse">
      {home.address && !editing && (
        <p className="address lines">{home.address}</p>
      )}
      {editing ? (
        <RecordForm
          fields={[
            {
              name: "address",
              label: "Adresse",
              type: "area",
              max: 200,
              placeholder: "Straße, Hausnummer, Stockwerk, Ort",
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
        <button className="secondary" onClick={() => setEditing(true)}>
          {home.address ? "Adresse ändern" : "Adresse eintragen"}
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
