import type { Day } from "./dates";

export type WeatherDay = {
  date: Day;
  /** WMO weather code */
  code: number;
  max: number;
  min: number;
  /** Millimetres */
  rain: number;
  /** Per cent */
  chance: number;
  /** Strongest gusts in km/h */
  wind: number;
};

/** Turns the answer of Open-Meteo into one entry per day. */
export function toForecast(answer: {
  daily: Record<string, (number | string | null)[]>;
}): WeatherDay[] {
  const { daily } = answer;
  const value = (name: string, i: number) => Number(daily[name]?.[i] ?? 0);
  return (daily.time ?? []).map((date, i) => ({
    date: String(date),
    code: value("weather_code", i),
    max: Math.round(value("temperature_2m_max", i)),
    min: Math.round(value("temperature_2m_min", i)),
    rain: Math.round(value("precipitation_sum", i) * 10) / 10,
    chance: value("precipitation_probability_max", i),
    wind: Math.round(value("wind_gusts_10m_max", i)),
  }));
}

export type Sky =
  "sun" | "partly" | "cloud" | "fog" | "rain" | "snow" | "storm";

export function sky(code: number): { icon: Sky; label: string } {
  if (code === 0) return { icon: "sun", label: "Klar" };
  if (code <= 2) return { icon: "partly", label: "Leicht bewölkt" };
  if (code === 3) return { icon: "cloud", label: "Bedeckt" };
  if (code <= 48) return { icon: "fog", label: "Nebel" };
  if (code <= 57) return { icon: "rain", label: "Nieselregen" };
  if (code <= 67) return { icon: "rain", label: "Regen" };
  if (code <= 77) return { icon: "snow", label: "Schnee" };
  if (code <= 82) return { icon: "rain", label: "Schauer" };
  if (code <= 86) return { icon: "snow", label: "Schneeschauer" };
  return { icon: "storm", label: "Gewitter" };
}

/** What the household can plan for a day, most important first. */
export function hints(day: WeatherDay): string[] {
  const found: string[] = [];
  const dry = day.chance < 30 && day.rain < 0.5;
  if (day.wind >= 65)
    found.push("Sturmböen: Balkon sichern und Tonnen erst spät rausstellen");
  if (day.min <= 0 && !dry) found.push("Glätte möglich: Gehweg streuen");
  if (day.min <= -5) found.push("Strenger Frost: Heizung nicht ganz abdrehen");
  if (day.max >= 30) found.push("Hitze: früh lüften, Pflanzen gießen");
  if (dry && day.max >= 12 && day.wind < 50)
    found.push("Gut, um Wäsche draußen zu trocknen");
  if (dry && day.max >= 5 && day.max < 30 && day.wind < 40)
    found.push("Gut zum Fensterputzen");
  if (dry && day.max >= 20 && day.wind < 40)
    found.push("Gut zum Grillen oder Draußensitzen");
  if (day.chance >= 70) found.push("Großeinkauf lieber verschieben");
  return found;
}
