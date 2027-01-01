export type WasteKind = "rest" | "bio" | "paper" | "yellow" | "tree";

export const WASTE: { kind: WasteKind; label: string }[] = [
  { kind: "rest", label: "Restmüll" },
  { kind: "bio", label: "Biomüll" },
  { kind: "paper", label: "Papiermüll" },
  { kind: "yellow", label: "Gelber Sack" },
  { kind: "tree", label: "Christbaum" },
];
export const wasteLabel = (kind: string) =>
  WASTE.find((w) => w.kind === kind)?.label ?? kind;

/** Every kind of notification can be switched off on its own. */
export const KINDS = [
  { kind: "waste_rest", group: "Müllabfuhr", label: "Restmüll" },
  { kind: "waste_bio", group: "Müllabfuhr", label: "Biomüll" },
  { kind: "waste_paper", group: "Müllabfuhr", label: "Papiermüll" },
  { kind: "waste_yellow", group: "Müllabfuhr", label: "Gelber Sack" },
  { kind: "waste_tree", group: "Müllabfuhr", label: "Christbaum" },
  {
    kind: "chore",
    group: "Putzen und Aufgaben",
    label: "Am Wochenende, wenn dein Putzdienst noch offen ist",
  },
  {
    kind: "task_due",
    group: "Putzen und Aufgaben",
    label: "Deine Aufgabe ist morgen fällig oder regelmäßig wieder dran",
  },
  {
    kind: "task_new",
    group: "Putzen und Aufgaben",
    label: "Neue Aufgabe für dich",
  },
  {
    kind: "swap",
    group: "Putzen und Aufgaben",
    label: "Jemand möchte einen Putzdienst tauschen oder antwortet dir",
  },
  {
    kind: "payment",
    group: "Geld",
    label: "Miete und andere Zahlungen, die du noch nicht abgehakt hast",
  },
  {
    kind: "money_request",
    group: "Geld",
    label: "Jemand möchte Geld vom WG-Konto (nur wenn du es verwaltest)",
  },
  {
    kind: "money_answer",
    group: "Geld",
    label: "Antwort auf deine Geldanfrage",
  },
  {
    kind: "proposal_new",
    group: "Einkaufsvorschläge",
    label: "Neuer Vorschlag zum Abstimmen",
  },
  {
    kind: "proposal_result",
    group: "Einkaufsvorschläge",
    label: "Ergebnis einer Abstimmung",
  },
  {
    kind: "supply_empty",
    group: "Einkaufsliste",
    label: "Etwas ist leer oder neu auf der Liste",
  },
  { kind: "pin_new", group: "Pinnwand", label: "Neue Nachricht" },
  { kind: "poll_new", group: "Pinnwand", label: "Neue Umfrage" },
  {
    kind: "rule_hint",
    group: "Regeln",
    label: "Jemand weist dich auf eine Hausregel hin",
  },
  {
    kind: "mail_here",
    group: "Post und Pakete",
    label: "Für dich ist Post oder ein Paket da",
  },
  {
    kind: "mail_expected",
    group: "Post und Pakete",
    label: "Jemand erwartet ein Paket oder ist für deins zuhause",
  },
  {
    kind: "gathering_new",
    group: "Großputz und Treffen",
    label: "Neuer Großputz, neues WG-Treffen oder neue Aktivität",
  },
  {
    kind: "gathering_date",
    group: "Großputz und Treffen",
    label: "Neuer Terminvorschlag oder der Termin steht",
  },
  {
    kind: "gathering_agenda",
    group: "Großputz und Treffen",
    label: "Neue Punkte und Anmerkungen zu deinem Treffen",
  },
  {
    kind: "cleaning_report",
    group: "Großputz und Treffen",
    label: "Zusammenfassung eines Großputzes ist da oder fehlt noch",
  },
  { kind: "event_new", group: "Kalender", label: "Neuer Eintrag" },
  {
    kind: "event_soon",
    group: "Kalender",
    label: "Am Tag vor einem Termin",
  },
  {
    kind: "damage",
    group: "Wohnung",
    label: "Neuer Schaden oder neuer Stand",
  },
  {
    kind: "landlord_new",
    group: "Wohnung",
    label: "Neue Meldung vom Vermieter",
  },
  {
    kind: "candidate",
    group: "Wohnung",
    label: "Neue Interessenten für ein Zimmer oder ein Ergebnis",
  },
  {
    kind: "deadline",
    group: "Wohnung",
    label: "Frist bei einem Dokument",
  },
  {
    kind: "laundry",
    group: "Wäsche",
    label: "Deine Wäsche hängt noch auf der Leine",
  },
  { kind: "meal_new", group: "Kochplan", label: "Jemand kocht" },
  {
    kind: "food_ready",
    group: "Kochplan",
    label: "Es gibt Essen, und du kannst mitessen",
  },
  {
    kind: "loan_due",
    group: "Verleih",
    label: "Etwas Geliehenes soll zurück",
  },
] as const;

export type Kind = (typeof KINDS)[number]["kind"];
