const IN = [
  "Mietvertrag oder Untermietvertrag unterschrieben",
  "Wohnungsgeberbestätigung bekommen",
  "Wohnsitz angemeldet (innerhalb von zwei Wochen)",
  "Kaution bezahlt",
  "Schlüssel übergeben und Anzahl notiert",
  "Zustand des Zimmers mit Fotos festgehalten",
  "Zählerstände eingetragen",
  "Name an Klingel und Briefkasten",
  "Miete und Nebenkosten neu aufgeteilt",
  "Zugang zu WLAN und App eingerichtet",
];
const OUT = [
  "Kündigungsfrist geprüft und schriftlich gekündigt",
  "Nachfolge für das Zimmer geklärt",
  "Zimmer, Keller und Kühlschrank geräumt",
  "Zimmer geputzt und Schäden besprochen",
  "Übergabeprotokoll unterschrieben",
  "Alle Schlüssel zurückgegeben",
  "Zählerstände eingetragen",
  "Kaution abgerechnet",
  "Ausgeliehenes zurückgegeben",
  "Dauerauftrag für die Miete beendet",
  "Eigene Verträge übergeben oder gekündigt (siehe Verträge)",
  "Wohnsitz umgemeldet und Nachsendeauftrag gestellt",
  "Name von Klingel und Briefkasten entfernt",
];

/** What the household usually has to think of. The list can be changed afterwards. */
export const moveChecklist = (kind: string): string[] =>
  kind === "in" ? IN : OUT;
