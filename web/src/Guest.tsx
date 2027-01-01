import { useEffect, useState } from "react";
import { localToday } from "../../shared/dates";
import type { Stop } from "../../shared/transit";
import { type Security, wifiText } from "../../shared/wifi";
import { Cards } from "./Cards";
import { messageOf, pb } from "./api";
import { DepartureRow } from "./Bus";
import { type Field, RecordForm } from "./forms";
import { Qr } from "./Household";
import { Card, DeleteButton, shortDay } from "./ui";
import type { Run, Wg } from "./useWg";

const REFRESH_MS = 60_000;

type View = {
  address: string;
  rules: string;
  wifi_name: string;
  wifi_password: string;
  wifi_security: Security;
  stops: Stop[];
};

/** What visitors see. They have no account. */
export function Guest({ token }: { token: string }) {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await pb.send<View>("/api/wg/guest", {
          method: "POST",
          body: { token },
        });
        if (!active) return;
        setView(next);
        setNow(Date.now());
        setError("");
      } catch (e) {
        if (!active) return;
        const gone =
          typeof e === "object" && e && "status" in e && e.status === 404;
        if (gone) setView(null);
        setError(gone ? "Dieser Link ist nicht mehr gültig." : messageOf(e));
      }
    };
    void load();
    const timer = window.setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [token]);

  return (
    <main className="guest">
      <header>
        <div>
          <small>Mieteinander</small>
          <h1>Schön, dass du da bist</h1>
        </div>
        {pb.authStore.isValid && (
          <a className="no-print" href="#infos">
            Zurück zur App
          </a>
        )}
      </header>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {view && (
        <Cards>
          {view.wifi_name && (
            <Card title="WLAN">
              <Qr
                label={`QR-Code für das WLAN ${view.wifi_name}`}
                text={wifiText(
                  view.wifi_name,
                  view.wifi_password,
                  view.wifi_security,
                )}
              />
              <p className="muted center">
                Mit der Handykamera scannen und verbinden.
              </p>
              <dl>
                <dt>Netz</dt>
                <dd>{view.wifi_name}</dd>
                {view.wifi_security !== "nopass" && (
                  <>
                    <dt>Passwort</dt>
                    <dd>
                      <code>{view.wifi_password}</code>
                    </dd>
                  </>
                )}
              </dl>
            </Card>
          )}
          {view.rules && (
            <Card title="Hausregeln">
              <p className="lines">{view.rules}</p>
            </Card>
          )}
          {view.address && (
            <Card title="Du bist hier">
              <p className="address lines">{view.address}</p>
            </Card>
          )}
          {view.stops.map((stop) => (
            <div className="no-print" key={stop.number}>
              <Card title={`Bus ab ${stop.name}`}>
                {stop.departures
                  .filter((d) => Date.parse(d.at) > now - 30_000)
                  .slice(0, 4)
                  .map((d) => (
                    <DepartureRow
                      key={`${d.line}${d.to}${d.platform}${d.planned}`}
                      d={d}
                      now={now}
                    />
                  ))}
              </Card>
            </div>
          ))}
        </Cards>
      )}
      {view && (
        <button
          className="secondary fit no-print"
          onClick={() => window.print()}
        >
          Als Aushang drucken
        </button>
      )}
    </main>
  );
}

const LINK: Field[] = [
  {
    name: "title",
    label: "Für wen?",
    required: true,
    max: 80,
    placeholder: "z. B. Besuch am Wochenende",
  },
  { name: "until", label: "Gültig bis (leer: unbegrenzt)", type: "date" },
];

/** Creates and withdraws the links for visitors. */
export function GuestAccess({ wg, run }: { wg: Wg; run: Run }) {
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState("");
  const today = localToday();
  return (
    <Card title="Gästezugang">
      <p className="muted">
        Besuch sieht damit WLAN, Hausregeln, Adresse und Busse, sonst nichts.
        Ein Konto braucht er nicht.
      </p>
      {wg.guestLinks.map((link) => {
        const url = `${window.location.origin}/#gast=${link.token}`;
        const expired = link.until !== "" && link.until < today;
        return (
          <div className="entry guest-link" key={link.id}>
            <b>{link.title}</b>
            <small className={expired ? "late" : ""}>
              {expired
                ? `Abgelaufen am ${shortDay(link.until)}`
                : link.until
                  ? `Gültig bis ${shortDay(link.until)}`
                  : "Gültig, bis ihr ihn löscht"}
            </small>
            {shown === link.id && (
              <>
                <Qr label={`QR-Code für ${link.title}`} text={url} />
                <p className="muted center">
                  Der Code geht nur auf Geräten, die eure App erreichen, zum
                  Beispiel im WLAN der WG.
                </p>
              </>
            )}
            <div className="buttons after">
              {!expired && (
                <>
                  <a className="button" href={`#gast=${link.token}`}>
                    Hier zeigen
                  </a>
                  <button
                    className="link"
                    aria-expanded={shown === link.id}
                    onClick={() => setShown(shown === link.id ? "" : link.id)}
                  >
                    {shown === link.id ? "Code verbergen" : "Code zum Scannen"}
                  </button>
                </>
              )}
              <DeleteButton
                what={link.title}
                onDelete={() =>
                  run(() => pb.collection("guest_links").delete(link.id))
                }
              />
            </div>
          </div>
        );
      })}
      {adding ? (
        <RecordForm
          fields={LINK}
          submit="Zugang anlegen"
          onCancel={() => setAdding(false)}
          onSave={async (values) => {
            const saved = await run(() =>
              pb.collection("guest_links").create(values),
            );
            if (saved) setAdding(false);
            return saved;
          }}
        />
      ) : (
        <button className="secondary" onClick={() => setAdding(true)}>
          Zugang anlegen
        </button>
      )}
    </Card>
  );
}
