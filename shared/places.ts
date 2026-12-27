import { streetKey } from "./collection";

/** What is worth knowing around the flat, with the OpenStreetMap tags it is found by */
export const PLACE_KINDS = [
  { kind: "delivery", label: "Lieferdienste" },
  { kind: "supermarket", label: "Supermärkte" },
  { kind: "bakery", label: "Bäcker" },
  { kind: "pharmacy", label: "Apotheken" },
  { kind: "hairdresser", label: "Friseure" },
  { kind: "chemist", label: "Drogerien" },
  { kind: "beverages", label: "Getränkemärkte" },
  { kind: "kiosk", label: "Kioske" },
  { kind: "food", label: "Restaurants & Imbisse" },
  { kind: "bar", label: "Cafés & Bars" },
  { kind: "doctor", label: "Ärzte" },
  { kind: "post", label: "Post & Pakete" },
  { kind: "bank", label: "Banken & Geldautomaten" },
] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number]["kind"];

const KIND_OF_TAG: Record<string, PlaceKind> = {
  supermarket: "supermarket",
  bakery: "bakery",
  pharmacy: "pharmacy",
  hairdresser: "hairdresser",
  chemist: "chemist",
  beverages: "beverages",
  kiosk: "kiosk",
  convenience: "kiosk",
  restaurant: "food",
  fast_food: "food",
  cafe: "bar",
  bar: "bar",
  pub: "bar",
  doctors: "doctor",
  post_office: "post",
  parcel_locker: "post",
  bank: "bank",
  atm: "bank",
};
const FOOD = "^(restaurant|fast_food|cafe)$";
const SHOPS =
  "^(supermarket|bakery|hairdresser|chemist|beverages|kiosk|convenience)$";
const AMENITIES =
  "^(pharmacy|restaurant|fast_food|cafe|bar|pub|doctors|post_office|parcel_locker|bank|atm)$";
const RADIUS = 2000;
const DELIVERY_RADIUS = 5000;
/** The query uses a rounded position, so it has to look a little further. */
const ROUNDING = 700;
const MAX_PER_KIND = 40;

export type Point = { lat: number; lon: number };
export type Place = {
  id: string;
  kinds: PlaceKind[];
  name: string;
  address: string;
  /** Metres as the crow flies */
  distance: number;
  phone: string;
  website: string;
  hours: string;
  map: string;
};
export type Nearby = {
  /** false if the street is not on the map. Distances then count from the middle of the postal code. */
  exact: boolean;
  places: Place[];
};

type Element = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: Point;
  tags?: Record<string, string>;
};
export type MapAnswer = { elements: Element[] };

/** All streets of a postal code. This way the map service does not learn which one is ours. */
export const streetsQuery = (zip: string): string =>
  `[out:json][timeout:30][bbox:47.2,5.8,55.1,15.1];area["boundary"="postal_code"]["postal_code"="${zip.replace(/\D/g, "")}"]->.a;way(area.a)["highway"]["name"];out tags center qt;`;

/** Two decimals are about one kilometre and do not give away the address. */
export function placesQuery({ lat, lon }: Point): string {
  const around = (radius: number) =>
    `(around:${radius + ROUNDING},${lat.toFixed(2)},${lon.toFixed(2)})`;
  return `[out:json][timeout:30];(nwr${around(DELIVERY_RADIUS)}["delivery"~"^(yes|only)$"]["amenity"~"${FOOD}"];nwr${around(RADIUS)}["shop"~"${SHOPS}"];nwr${around(RADIUS)}["amenity"~"${AMENITIES}"];);out tags center;`;
}

const pointOf = (e: Element): Point | null =>
  e.center ??
  (e.lat !== undefined && e.lon !== undefined
    ? { lat: e.lat, lon: e.lon }
    : null);

/** The middle of our street, or of all streets if it is unknown */
export function homeOf(
  answer: MapAnswer,
  street: string,
): (Point & { exact: boolean }) | null {
  const ours = answer.elements.filter(
    (e) => streetKey(e.tags?.name ?? "") === streetKey(street),
  );
  const points = (ours.length > 0 ? ours : answer.elements)
    .map(pointOf)
    .filter((p) => p !== null);
  if (points.length === 0) return null;
  const mean = (pick: (p: Point) => number) =>
    points.reduce((sum, p) => sum + pick(p), 0) / points.length;
  return {
    lat: mean((p) => p.lat),
    lon: mean((p) => p.lon),
    exact: ours.length > 0,
  };
}

function metres(a: Point, b: Point): number {
  const perDegree = 111_320;
  const x = (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180);
  return Math.round(Math.hypot(x, a.lat - b.lat) * perDegree);
}

const WORDS: [RegExp, string][] = [
  [/\bTu\b/g, "Di"],
  [/\bWe\b/g, "Mi"],
  [/\bTh\b/g, "Do"],
  [/\bSu\b/g, "So"],
  [/\bPH\b/g, "Feiertag"],
  [/\b(off|closed)\b/g, "zu"],
  [/\bopen\b/g, "offen"],
  [/^24\/7$/, "Immer offen"],
];
export const germanHours = (hours: string): string =>
  WORDS.reduce((text, [word, german]) => text.replace(word, german), hours)
    .replace(/,(?=\S)/g, ", ")
    .replace(/\s*;\s*/g, "; ");

/** Anyone can edit the map, so only real web addresses are let through. */
const webAddress = (text: string): string => {
  const url = text.split(";")[0]!.trim();
  if (/^https?:\/\/[^\s"<>]+$/i.test(url)) return url;
  return /^www\.[^\s"<>]+$/i.test(url) ? `https://${url}` : "";
};

const isDelivery = (tags: Record<string, string>) =>
  new RegExp(FOOD).test(tags.amenity ?? "") &&
  (/^(yes|only)$/.test(tags.delivery ?? "") ||
    (!tags.delivery &&
      /(liefer|pizza)-?\s?(service|dienst)|pizza-?\s?express/i.test(
        tags.name ?? "",
      )));

/** The nearest places of every kind */
export function toPlaces(answer: MapAnswer, home: Point): Place[] {
  const found: Place[] = [];
  for (const e of answer.elements) {
    const tags = e.tags ?? {};
    const point = pointOf(e);
    const name = tags.name ?? tags.brand ?? tags.operator;
    if (!point || !name) continue;
    const distance = metres(home, point);
    const kind =
      KIND_OF_TAG[tags.shop ?? ""] ?? KIND_OF_TAG[tags.amenity ?? ""];
    const kinds: PlaceKind[] = [];
    if (isDelivery(tags) && distance <= DELIVERY_RADIUS) kinds.push("delivery");
    if (kind && distance <= RADIUS) kinds.push(kind);
    if (kinds.length === 0) continue;
    const street = tags["addr:street"] ?? "";
    found.push({
      id: `${e.type}/${e.id}`,
      kinds,
      name,
      address: `${street} ${street && (tags["addr:housenumber"] ?? "")}`.trim(),
      distance,
      phone: (tags.phone ?? tags["contact:phone"] ?? "").split(";")[0]!.trim(),
      website: webAddress(tags.website ?? tags["contact:website"] ?? ""),
      hours: germanHours(tags.opening_hours ?? ""),
      map: `https://www.openstreetmap.org/${e.type}/${e.id}`,
    });
  }
  found.sort((a, b) => a.distance - b.distance);
  const count = new Map<PlaceKind, number>();
  return found.filter((place) => {
    const kept = place.kinds.filter((k) => (count.get(k) ?? 0) < MAX_PER_KIND);
    kept.forEach((k) => count.set(k, (count.get(k) ?? 0) + 1));
    place.kinds = kept;
    return kept.length > 0;
  });
}
