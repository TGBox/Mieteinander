import { type FormEvent, useState } from "react";
import { renderSVG } from "uqr";
import { type Security, wifiText } from "../../shared/wifi";
import { type Household as Home, HOUSEHOLD, pb } from "./api";
import { Card } from "./ui";
import type { Run } from "./useWg";

type Match = { label: string; lat: number; lon: number };

const update = (values: Partial<Home>) =>
  pb.collection("household").update(HOUSEHOLD, values);

export function Address({ home, run }: { home: Home; run: Run }) {
  const [editing, setEditing] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const located = home.lat !== 0 || home.lon !== 0;

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("address"));
    await run(async () =>
      setMatches(
        await pb.send<Match[]>("/api/wg/locate", {
          method: "POST",
          body: { text },
        }),
      ),
    );
  }
  async function choose({ label, lat, lon }: Match) {
    if (await run(() => update({ address: label, lat, lon }))) {
      setEditing(false);
      setMatches(null);
    }
  }

  return (
    <Card title="Unsere Adresse">
      {home.address && <p className="address">{home.address}</p>}
      {!located && (
        <p className="muted">
          Mit der Adresse findet die App eure Haltestellen und das Wetter.
        </p>
      )}
      {editing ? (
        <>
          <form className="inset" onSubmit={search}>
            <label>
              Straße, Hausnummer und Ort
              <input
                name="address"
                required
                minLength={3}
                maxLength={200}
                defaultValue={home.address}
                autoComplete="street-address"
              />
            </label>
            <p className="muted">
              Zum Suchen geht die Adresse einmal an den Fahrplandienst
              Transitous.
            </p>
            <div className="buttons">
              <button className="primary">Suchen</button>
              <button
                type="button"
                className="link"
                onClick={() => setEditing(false)}
              >
                Abbrechen
              </button>
            </div>
          </form>
          {matches?.length === 0 && (
            <p role="status">Nichts gefunden. Prüfe die Schreibweise.</p>
          )}
          {matches?.map((m) => (
            <div className="row" key={`${m.lat},${m.lon}`}>
              <span className="grow">{m.label}</span>
              <button className="secondary" onClick={() => choose(m)}>
                Das ist es
              </button>
            </div>
          ))}
        </>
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
          <div
            className="qr"
            role="img"
            aria-label={`QR-Code für das WLAN ${wifi_name}`}
            dangerouslySetInnerHTML={{
              __html: renderSVG(
                wifiText(wifi_name, wifi_password, wifi_security),
              ),
            }}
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
