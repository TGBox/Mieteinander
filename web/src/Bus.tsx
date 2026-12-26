import { useEffect, useState } from "react";
import type { Departure, Stop } from "../../shared/transit";
import { HOUSEHOLD, messageOf, pb } from "./api";
import { Card } from "./ui";
import type { Run, Wg } from "./useWg";

const REFRESH_MS = 60_000;
const TICK_MS = 10_000;

type Board = { stops: Stop[]; fetched: string; stale: boolean };

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });

/** Loads the board while the page is visible. */
function useBoard(place: string) {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!place) return;
    let active = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await pb.send<Board>("/api/wg/departures", {});
        if (!active) return;
        setBoard(next);
        setError("");
        setNow(Date.now());
      } catch (e) {
        if (active) setError(messageOf(e));
      }
    };
    void load();
    const refresh = window.setInterval(load, REFRESH_MS);
    const tick = window.setInterval(() => setNow(Date.now()), TICK_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      window.clearInterval(refresh);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", load);
    };
  }, [place]);

  return { board, error, now };
}

function DepartureRow({ d, now }: { d: Departure; now: number }) {
  const minutes = Math.floor((Date.parse(d.at) - now) / 60_000);
  const delay = Math.round((Date.parse(d.at) - Date.parse(d.planned)) / 60_000);
  return (
    <div className="row departure">
      <span className="line">{d.line}</span>
      <div className="grow">
        <b className={d.cancelled ? "struck" : ""}>{d.to}</b>
        <small className={d.cancelled || delay > 2 ? "late" : ""}>
          {d.cancelled
            ? "Fällt aus"
            : !d.live
              ? `${clock(d.planned)}, nach Fahrplan`
              : delay > 0
                ? `${clock(d.planned)}, ${delay} Min. später`
                : delay < 0
                  ? `${clock(d.planned)}, ${-delay} Min. früher`
                  : `${clock(d.planned)}, pünktlich`}
        </small>
      </div>
      {!d.cancelled && (
        <strong className={d.live ? "live" : ""}>
          {minutes < 1
            ? "jetzt"
            : minutes < 60
              ? `${minutes} min`
              : clock(d.at)}
        </strong>
      )}
    </div>
  );
}

export function Bus({ wg, run }: { wg: Wg; run: Run }) {
  const home = wg.household[0];
  const located = !!home && (home.lat !== 0 || home.lon !== 0);
  const { board, error, now } = useBoard(
    located ? `${home.lat},${home.lon},${home.bus_radius}` : "",
  );

  if (!located)
    return (
      <Card title="Wo wohnt ihr?">
        <p>
          Trage unter <a href="#infos">Infos</a> eure Adresse ein, dann stehen
          hier die Busse an den nächsten Haltestellen.
        </p>
      </Card>
    );

  const upcoming = (stop: Stop) =>
    stop.departures.filter((d) => Date.parse(d.at) > now - 30_000);

  return (
    <>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!board && !error && <p className="muted">Lädt …</p>}
      {board?.stale && (
        <p role="status" className="error">
          Der Fahrplandienst antwortet nicht. Du siehst den Stand von{" "}
          {clock(board.fetched)}.
        </p>
      )}
      {board?.stops.length === 0 && (
        <Card title="Gerade fährt nichts">
          <p className="muted">
            Im Umkreis von {home.bus_radius} Metern gibt es keine Abfahrten. Du
            kannst den Umkreis unten vergrößern.
          </p>
        </Card>
      )}
      <div className="cards">
        {board?.stops.map((stop) => (
          <Card key={stop.name} title={stop.name}>
            <small>etwa {stop.meters} m entfernt</small>
            {upcoming(stop).map((d) => (
              <DepartureRow
                key={`${d.line}${d.to}${d.planned}`}
                d={d}
                now={now}
              />
            ))}
          </Card>
        ))}
      </div>
      <div className="foot">
        <label>
          Umkreis
          <select
            value={home.bus_radius}
            onChange={(e) => {
              const bus_radius = Number(e.target.value);
              void run(() =>
                pb.collection("household").update(HOUSEHOLD, { bus_radius }),
              );
            }}
          >
            {[300, 600, 1000, 1500, 2000].map((m) => (
              <option key={m} value={m}>
                {m} m
              </option>
            ))}
          </select>
        </label>
        <p className="muted">
          Grüne Zeiten sind live, die anderen kommen aus dem Fahrplan. Daten:{" "}
          <a
            href="https://transitous.org/sources/"
            target="_blank"
            rel="noreferrer"
          >
            Transitous
          </a>{" "}
          und{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            OpenStreetMap
          </a>
        </p>
      </div>
    </>
  );
}
