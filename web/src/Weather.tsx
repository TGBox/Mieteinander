import { addDays, localToday } from "../../shared/dates";
import { wasteLabel } from "../../shared/notices";
import { hints, type Sky, sky } from "../../shared/weather";
import { Card, longDay, when } from "./ui";
import type { Wg } from "./useWg";

const CLOUD = "M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.6 3.6 0 0 0 1 7";
const ICONS: Record<Sky, string> = {
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.5 1.5M18.5 18.5L20 20M4 20l1.5-1.5M18.5 5.5L20 4",
  partly: `${CLOUD}M9 4.5V3M4.5 6L3.5 5M13.5 6l1-1M3.5 10H2`,
  cloud: CLOUD,
  fog: "M4 8h16M2 12h16M6 16h16M4 20h12",
  rain: `${CLOUD}M8 21l-.7 1.5M12.5 21l-.7 1.5M17 21l-.7 1.5`,
  snow: `${CLOUD}M8 21v.5M12 22v.5M16 21v.5`,
  storm: `${CLOUD}M13 13l-3 4h4l-3 5`,
};

export function Weather({ wg }: { wg: Wg }) {
  const today = localToday();
  const home = wg.household[0];
  const feed = wg.feeds.find((f) => f.name === "weather");
  const days = (feed?.data ?? []).filter((d) => d.date >= today);

  if (!home || (home.lat === 0 && home.lon === 0))
    return (
      <Card title="Wo wohnt ihr?">
        <p>
          Trage unter <a href="#infos">Infos</a> eure Adresse ein, dann steht
          hier die Vorhersage.
        </p>
      </Card>
    );
  if (days.length === 0)
    return (
      <p className="muted">
        Die Vorhersage wird geladen. Das dauert etwa eine Minute.
      </p>
    );

  return (
    <>
      <div className="cards">
        {days.map((d) => {
          const { icon, label } = sky(d.code);
          const plans = [
            ...wg.waste
              .filter((w) => w.date === d.date)
              .map((w) => `${wasteLabel(w.kind)} wird abgeholt`),
            ...wg.tasks
              .filter((t) => !t.done && t.due_on === d.date)
              .map((t) => `Fällig: ${t.title}`),
          ];
          const title =
            d.date === today
              ? "Heute"
              : d.date === addDays(today, 1)
                ? "Morgen"
                : longDay(d.date);
          return (
            <Card key={d.date} title={title}>
              <div className="row weather">
                <svg
                  aria-hidden="true"
                  width="48"
                  height="48"
                  viewBox="0 0 24 24"
                >
                  <path d={ICONS[icon]} />
                </svg>
                <div className="grow">
                  <b>{label}</b>
                  <small>
                    Regen {d.chance} %
                    {d.rain > 0 && `, ${String(d.rain).replace(".", ",")} mm`} ·
                    Böen {d.wind} km/h
                  </small>
                </div>
                <strong>
                  {d.max}° <small>{d.min}°</small>
                </strong>
              </div>
              {(plans.length > 0 || hints(d).length > 0) && (
                <ul>
                  {plans.map((p) => (
                    <li key={p}>
                      <b>{p}</b>
                    </li>
                  ))}
                  {hints(d).map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
      <p className="muted">
        Stand {when(feed!.fetched)}, wird stündlich erneuert. Daten:{" "}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{" "}
        (CC BY 4.0)
      </p>
    </>
  );
}
