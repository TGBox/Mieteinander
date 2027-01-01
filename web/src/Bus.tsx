import { useEffect, useState } from "react";
import type { Departure, Stop } from "../../shared/transit";
import { Cards } from "./Cards";
import { HOUSEHOLD, messageOf, pb } from "./api";
import { Card } from "./ui";
import type { Run, Wg } from "./useWg";

const REFRESH_MS = 30_000;
const TICK_MS = 10_000;

type Board = { stops: Stop[]; fetched: string; stale: boolean };
type StopName = { number: number; name: string };

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });

/** Loads the board while the page is visible. */
function useBoard(stops: string) {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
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
  }, [stops]);

  return { board, error, now };
}

export function DepartureRow({ d, now }: { d: Departure; now: number }) {
  const minutes = Math.floor((Date.parse(d.at) - now) / 60_000);
  const delay = Math.round((Date.parse(d.at) - Date.parse(d.planned)) / 60_000);
  const state = !d.live
    ? "nach Fahrplan"
    : delay > 0
      ? `${delay} Min. später`
      : delay < 0
        ? `${-delay} Min. früher`
        : "pünktlich";
  return (
    <div className="row departure">
      <span className="line">{d.line}</span>
      <div className="grow">
        <b>{d.to}</b>
        <small className={d.live && delay > 2 ? "late" : ""}>
          {clock(d.planned)}, {state}
          {d.platform && `, Steig ${d.platform}`}
        </small>
      </div>
      <strong className={d.live ? "live" : ""}>
        {minutes < 1 ? "jetzt" : minutes < 60 ? `${minutes} min` : clock(d.at)}
      </strong>
    </div>
  );
}

function StopPicker({ chosen, run }: { chosen: number[]; run: Run }) {
  const [all, setAll] = useState<StopName[]>([]);
  const nameOf = (number: number) =>
    all.find((s) => s.number === number)?.name ?? `Haltestelle ${number}`;
  const save = (stops: number[]) =>
    run(() =>
      pb
        .collection("household")
        .update(HOUSEHOLD, { bus_stops: stops.join(",") }),
    );
  const load = () => {
    if (all.length === 0)
      void run(async () =>
        setAll(await pb.send<StopName[]>("/api/wg/stops", {})),
      );
  };
  return (
    <details onToggle={(e) => e.currentTarget.open && load()}>
      <summary>Haltestellen ändern</summary>
      {all.length === 0 ? (
        <p className="muted">Lädt …</p>
      ) : (
        <>
          {chosen.map((number) => (
            <div className="row" key={number}>
              <span className="grow">{nameOf(number)}</span>
              <button
                className="link"
                aria-label={`${nameOf(number)} entfernen`}
                onClick={() => save(chosen.filter((n) => n !== number))}
              >
                Entfernen
              </button>
            </div>
          ))}
          <label>
            Haltestelle hinzufügen
            <select
              value=""
              onChange={(e) => save([...chosen, Number(e.target.value)])}
            >
              <option value="" disabled>
                Auswählen
              </option>
              {all
                .filter((s) => !chosen.includes(s.number))
                .map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.name}
                  </option>
                ))}
            </select>
          </label>
        </>
      )}
    </details>
  );
}

/** The next departures for the start page */
export function NextBuses({ wg }: { wg: Wg }) {
  const stops = wg.household[0]?.bus_stops ?? "";
  const { board, error, now } = useBoard(stops);
  if (board?.stops.length === 0) return null;
  return (
    <Card title="Nächste Busse">
      {error && <p className="muted">{error}</p>}
      {!board && !error && <p className="muted">Lädt …</p>}
      {board?.stops.map((stop) => {
        const next = stop.departures
          .filter((d) => Date.parse(d.at) > now - 30_000)
          .slice(0, 2);
        return (
          <div key={stop.number}>
            <small>{stop.name}</small>
            {next.length === 0 && <p>Gerade fährt hier nichts.</p>}
            {next.map((d) => (
              <DepartureRow
                key={`${d.line}${d.to}${d.platform}${d.planned}`}
                d={d}
                now={now}
              />
            ))}
          </div>
        );
      })}
      <a href="#bus">Alle Abfahrten</a>
    </Card>
  );
}

export function Bus({ wg, run }: { wg: Wg; run: Run }) {
  const stops = wg.household[0]?.bus_stops ?? "";
  const { board, error, now } = useBoard(stops);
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
          Die SWU antwortet gerade nicht. Du siehst den Stand von{" "}
          {clock(board.fetched)}.
        </p>
      )}
      {board?.stops.length === 0 && <p>Wählt unten eure Haltestellen aus.</p>}
      <Cards>
        {board?.stops.map((stop) => (
          <Card key={stop.number} title={stop.name}>
            {upcoming(stop).length === 0 && (
              <p className="muted">Gerade fährt hier nichts.</p>
            )}
            {upcoming(stop).map((d) => (
              <DepartureRow
                key={`${d.line}${d.to}${d.platform}${d.planned}`}
                d={d}
                now={now}
              />
            ))}
          </Card>
        ))}
        <Card title="Anzeige">
          <StopPicker
            chosen={stops.split(",").filter(Boolean).map(Number)}
            run={run}
          />
          <p className="muted">
            Grüne Zeiten sind live, die anderen kommen aus dem Fahrplan. Daten:{" "}
            <a
              href="https://api.swu.de/mobility/"
              target="_blank"
              rel="noreferrer"
            >
              SWU
            </a>
          </p>
        </Card>
      </Cards>
    </>
  );
}
