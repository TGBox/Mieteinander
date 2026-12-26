/** The part of the Transitous (MOTIS) answer that is used here */
type StopTime = {
  headsign?: string;
  routeShortName?: string;
  displayName?: string;
  realTime?: boolean;
  cancelled?: boolean;
  tripCancelled?: boolean;
  place: {
    name: string;
    lat: number;
    lon: number;
    departure?: string;
    scheduledDeparture?: string;
  };
};

export type Departure = {
  line: string;
  to: string;
  /** Expected departure, including delays if `live` is set */
  at: string;
  planned: string;
  live: boolean;
  cancelled: boolean;
};
export type Stop = { name: string; meters: number; departures: Departure[] };

const MAX_STOPS = 5;
const MAX_DEPARTURES = 8;

export function meters(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.round(Math.sqrt(x * x + y * y) * 6_371_000);
}

/** Groups departures by stop, nearest stop first. */
export function toBoard(
  answer: { stopTimes?: StopTime[] },
  home: { lat: number; lon: number },
): Stop[] {
  const stops = new Map<string, Stop>();
  for (const s of answer.stopTimes ?? []) {
    const at = s.place.departure ?? s.place.scheduledDeparture;
    if (!at) continue; // the bus ends here
    const distance = meters(home, s.place);
    const stop = stops.get(s.place.name) ?? {
      name: s.place.name,
      meters: distance,
      departures: [],
    };
    stop.meters = Math.min(stop.meters, distance);
    stop.departures.push({
      line: s.displayName || s.routeShortName || "Bus",
      to: s.headsign ?? "",
      at,
      planned: s.place.scheduledDeparture ?? at,
      live: s.realTime === true,
      cancelled: s.cancelled === true || s.tripCancelled === true,
    });
    stops.set(stop.name, stop);
  }
  return [...stops.values()]
    .sort((a, b) => a.meters - b.meters)
    .slice(0, MAX_STOPS)
    .map((stop) => ({
      ...stop,
      departures: stop.departures
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
        .slice(0, MAX_DEPARTURES),
    }));
}
