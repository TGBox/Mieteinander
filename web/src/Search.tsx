import { useState } from "react";
import { formatEuro } from "../../shared/money";
import { search } from "../../shared/search";
import { feedOf } from "./api";
import { Card, shortDay } from "./ui";
import type { Wg } from "./useWg";

type Entry = { key: string; tab: string; title: string; text: string };
type Area = { readonly id: string; readonly label: string };

const MAX_HITS = 40;
const join = (...parts: (string | false | undefined)[]) =>
  parts.filter(Boolean).join(" · ");

/** Everything worth finding. Passwords are left out on purpose. */
function entriesOf(wg: Wg): Entry[] {
  const name = (id: string) => wg.users.find((u) => u.id === id)?.name;
  const home = wg.household[0];
  const list = <T extends { id: string }>(
    tab: string,
    rows: T[],
    entry: (row: T) => { title: string; text: string },
  ): Entry[] => rows.map((row) => ({ key: row.id, tab, ...entry(row) }));
  const place = (tab: string, title: string, text = "") =>
    text ? [{ key: title, tab, title, text }] : [];
  return [
    ...list("infos", wg.contacts, (c) => ({
      title: c.name,
      text: join(c.phone, c.note),
    })),
    ...list("infos", wg.facts, (f) => ({ title: f.label, text: f.value })),
    ...list("dokumente", wg.meters, (m) => {
      const last = wg.readings.find((r) => r.meter === m.id);
      return {
        title: m.title,
        text: join(
          m.number && `Zähler ${m.number}`,
          m.place,
          last && `Stand ${last.value} ${m.unit}`,
        ),
      };
    }),
    ...list("dokumente", wg.documents, (d) => ({
      title: d.title,
      text: join(d.deadline && `Frist ${shortDay(d.deadline)}`, d.note),
    })),
    ...list("vertraege", wg.contracts, (c) => ({
      title: c.title,
      text: join(
        "Vertrag",
        ...c.holders.map(name),
        c.outside,
        c.provider,
        c.number && `Nr. ${c.number}`,
        c.note,
      ),
    })),
    ...list("wg", wg.users, (u) => ({
      title: u.name,
      text: join(u.phone, u.about, u.emergency_name, u.emergency_phone),
    })),
    ...place("infos", "Unsere Anschrift", home?.address),
    ...place("infos", "WLAN", home?.wifi_name),
    ...place("pinnwand", "Hausregeln", home?.rules),
    ...list("aufgaben", wg.tasks, (t) => ({
      title: t.title,
      text: join(name(t.assignee), t.done && "erledigt"),
    })),
    ...list("aufgaben", wg.routines, (r) => ({
      title: r.title,
      text: `Wieder am ${shortDay(r.next_on)}`,
    })),
    ...list("einkauf", wg.supplies, (s) => ({
      title: s.title,
      text: join(s.needed ? "Auf der Einkaufsliste" : "Vorrat", s.note),
    })),
    ...list("kalender", wg.events, (e) => ({
      title: e.title,
      text: join(shortDay(e.from), e.note),
    })),
    ...list("pinnwand", wg.pins, (p) => ({
      title: p.text,
      text: name(p.created_by) ?? "",
    })),
    ...list("pinnwand", wg.polls, (p) => ({
      title: p.title,
      text: p.options.split("\n").join(", "),
    })),
    ...list("post", wg.mail, (m) => ({
      title: m.title || (m.kind === "letter" ? "Brief" : "Paket"),
      text: join(`Post für ${name(m.user)}`, m.note),
    })),
    ...list("treffen", wg.gatherings, (g) => ({
      title: g.title,
      text: join(
        g.kind === "cleaning" ? "Großputz" : "WG-Treffen",
        g.day && shortDay(g.day),
        g.note,
      ),
    })),
    ...list("treffen", wg.gatheringNotes, (n) => ({
      title: n.text || "Bild vom Großputz",
      text: join("Zusammenfassung", name(n.user)),
    })),
    ...list("treffen", wg.agendaItems, (i) => ({
      title: i.title,
      text: "Punkt für ein WG-Treffen",
    })),
    ...list("aufgaben", wg.steps, (s) => ({
      title: s.title,
      text: join(
        "Unteraufgabe",
        wg.chores.find((c) => c.id === s.chore)?.title,
      ),
    })),
    ...list("wohnung", wg.damages, (d) => ({
      title: d.title,
      text: d.description,
    })),
    ...list("wohnung", wg.landlordNews, (n) => ({
      title: n.title,
      text: n.text,
    })),
    ...list("kochen", wg.meals, (m) => ({
      title: m.title,
      text: join(shortDay(m.day), m.note, m.ingredients),
    })),
    ...list("kochen", wg.dishes, (d) => ({
      title: d.title,
      text: join("Lieblingsgericht", d.ingredients, d.note),
    })),
    ...list("verleih", wg.loans, (l) => ({
      title: l.title,
      text: join(
        name(l.owner),
        l.outside,
        l.returned ? "zurück" : "noch verliehen",
      ),
    })),
    ...list("umgebung", wg.places, (p) => ({
      title: p.name,
      text: join(p.phone, p.note),
    })),
    ...list("umgebung", feedOf(wg.feeds, "places")?.data.places ?? [], (p) => ({
      title: p.name,
      text: join(p.address, p.phone, p.hours),
    })),
    ...list("veranstaltungen", feedOf(wg.feeds, "events")?.data ?? [], (e) => ({
      title: e.title,
      text: join(shortDay(e.day), e.place),
    })),
    ...list("wg", wg.moves, (m) => ({
      title: m.name,
      text: join(
        m.kind === "in" ? "Einzug" : "Auszug",
        shortDay(m.day),
        m.note,
      ),
    })),
    ...list("kasse", wg.proposals, (p) => ({
      title: p.title,
      text: join("Vorschlag", p.reason),
    })),
    ...list("kasse", wg.purchases, (p) => ({
      title: p.title,
      text: join(
        formatEuro(p.amount),
        shortDay(p.bought_on),
        name(p.buyer),
        p.note,
      ),
    })),
    ...list("kasse", wg.regularCosts, (c) => ({
      title: c.title,
      text: join("Regelmäßig", formatEuro(c.amount), c.note),
    })),
    ...list("infos", wg.payments, (p) => ({
      title: p.title,
      text: join("Zahlung", p.amount > 0 && formatEuro(p.amount), p.note),
    })),
    ...list("infos", wg.rent, (r) => ({
      title: r.title,
      text: join("Mietkosten", formatEuro(r.amount), r.note),
    })),
  ];
}

export function Search({ wg, areas }: { wg: Wg; areas: readonly Area[] }) {
  const [query, setQuery] = useState("");
  const hits = search(query, [
    ...areas.map((a) => ({
      key: `tab-${a.id}`,
      tab: a.id,
      title: a.label,
      text: "",
    })),
    ...entriesOf(wg),
  ]);
  return (
    <Card title="Wonach suchst du?">
      <input
        type="search"
        aria-label="Suchbegriff"
        autoFocus
        value={query}
        placeholder="z. B. Stromzähler, Hausmeister, Mietvertrag"
        onChange={(e) => setQuery(e.target.value)}
      />
      <p role="status" className="muted">
        {query.trim() === ""
          ? "Die Suche geht durch alle Bereiche der App."
          : hits.length === 0
            ? "Nichts gefunden. Versuch es mit einem kürzeren Wort."
            : hits.length === 1
              ? "1 Treffer"
              : `${hits.length} Treffer`}
      </p>
      {hits.slice(0, MAX_HITS).map((h) => (
        <a className="notice" key={h.key} href={`#${h.tab}`}>
          <span className="grow">
            <b>{h.title}</b>
            {h.text && <small className="lines">{h.text}</small>}
          </span>
          <small>{areas.find((a) => a.id === h.tab)?.label}</small>
        </a>
      ))}
    </Card>
  );
}
