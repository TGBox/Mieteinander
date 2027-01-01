/**
 * The navigation: a few areas, each with its pages as tabs.
 * The id of a page is also its address, as in "#kalender".
 */
export const AREAS = [
  {
    label: "Heute",
    icon: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
    phone: true,
    pages: [{ id: "heute", label: "Heute" }],
  },
  {
    label: "Haushalt",
    icon: "M4 6l2 2 3-3M12 7h8M4 13l2 2 3-3M12 14h8M12 20h8M5 20h2",
    phone: true,
    pages: [
      { id: "aufgaben", label: "Aufgaben" },
      { id: "post", label: "Post & Pakete" },
      { id: "reservieren", label: "Waschen & Bad" },
      { id: "wohnung", label: "Schäden & Vermieter" },
    ],
  },
  {
    label: "Einkauf",
    icon: "M3 4h3l2.5 11h9.5L20 8H7M9.5 19.5v.5M17 19.5v.5",
    phone: true,
    pages: [
      { id: "einkauf", label: "Einkaufsliste" },
      { id: "kochen", label: "Kochplan" },
      { id: "mitessen", label: "Mitessen" },
      { id: "rezepte", label: "Rezepte" },
    ],
  },
  {
    label: "WG",
    icon: "M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2 20c0-4 3-6 6-6s6 2 6 6M16 11a3 3 0 1 0 0-6M17 14c3 0 5 2 5 6",
    phone: true,
    pages: [
      { id: "kalender", label: "Kalender" },
      { id: "aktivitaeten", label: "Aktivitäten" },
      { id: "pinnwand", label: "Pinnwand & Umfragen" },
      { id: "treffen", label: "Großputz & Treffen" },
      { id: "verleih", label: "Verleih" },
      { id: "schluessel", label: "Schlüssel" },
      { id: "wg", label: "Unsere WG" },
      { id: "mitbewohnersuche", label: "Mitbewohnersuche" },
    ],
  },
  {
    label: "Geld",
    icon: "M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 7l11-4v4M16 13.5h1",
    phone: false,
    pages: [
      { id: "miete", label: "Konto & Miete" },
      { id: "kasse", label: "Käufe" },
      { id: "statistik", label: "Statistik" },
    ],
  },
  {
    label: "Infos",
    icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.5v.5",
    phone: false,
    pages: [
      { id: "infos", label: "Infos" },
      { id: "regeln", label: "Regeln" },
      { id: "orte", label: "Wo ist was?" },
      { id: "dokumente", label: "Dokumente & Zähler" },
      { id: "vertraege", label: "Verträge" },
    ],
  },
  {
    label: "Ulm",
    icon: "M12 21c4-5 7-8 7-12a7 7 0 0 0-14 0c0 4 3 7 7 12M12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
    phone: false,
    pages: [
      { id: "bus", label: "Bus" },
      { id: "wetter", label: "Wetter" },
      { id: "umgebung", label: "In der Nähe" },
      { id: "veranstaltungen", label: "Partys & Events" },
    ],
  },
] as const;

/** Reached through the header, or on phones through "Mehr" */
const EXTRA = [
  { id: "suche", label: "Suche" },
  { id: "konto", label: "Dein Konto" },
  { id: "mitteilungen", label: "Mitteilungen" },
  { id: "mehr", label: "Mehr" },
] as const;

export type Area = (typeof AREAS)[number];
export type PageId = Area["pages"][number]["id"] | (typeof EXTRA)[number]["id"];
export type Page = { id: PageId; label: string; area?: string };

/** Every page with the area it belongs to */
export const PAGES: Page[] = [
  ...AREAS.flatMap((area) =>
    area.pages.map((page): Page => ({ ...page, area: area.label })),
  ),
  ...EXTRA,
];

export const areaOf = (id: PageId): Area | undefined =>
  AREAS.find((area) => area.pages.some((page) => page.id === id));
