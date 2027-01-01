import { useState } from "react";
import { GATHERINGS } from "../../shared/gatherings";
import { formatEuro } from "../../shared/money";
import { search } from "../../shared/search";
import { feedOf } from "./api";
import type { Page } from "./areas";
import { pageOf } from "./Gatherings";
import { Card, shortDay } from "./ui";
import type { Wg } from "./useWg";

type Entry = { key: string; tab: string; title: string; text: string };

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
    ...place("regeln", "Unsere Regeln", home?.rules),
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
      text: join(
        s.needed ? "Auf der Einkaufsliste" : "Vorrat",
        s.owner && `Gehört ${name(s.owner)}`,
        s.note,
      ),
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
    ...wg.gatherings.map((g) => ({
      key: g.id,
      tab: pageOf(g) as string,
      title: g.title,
      text: join(GATHERINGS[g.kind], g.day && shortDay(g.day), g.place, g.note),
    })),
    ...list("treffen", wg.gatheringNotes, (n) => ({
      title: n.text || "Bild vom Großputz",
      text: join("Zusammenfassung", name(n.user)),
    })),
    ...wg.agendaItems.flatMap((i) => {
      const plan = wg.gatherings.find((g) => g.id === i.gathering);
      return plan
        ? [
            {
              key: i.id,
              tab: pageOf(plan) as string,
              title: i.title,
              text: plan.title,
            },
          ]
        : [];
    }),
    ...list("aufgaben", wg.steps, (s) => ({
      title: s.title,
      text: join(
        "Unteraufgabe",
        wg.chores.find((c) => c.id === s.chore)?.title,
      ),
    })),
    ...list("infos", wg.landlords, (l) => ({
      title: l.name,
      text: join(
        "Vermieterin oder Vermieter",
        l.company,
        l.phone,
        l.mobile,
        l.email,
        l.city,
      ),
    })),
    ...list("orte", wg.stashes, (s) => ({
      title: s.title,
      text: join(s.place, s.later && `Danach: ${s.later}`, s.note),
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
    ...list("mitessen", wg.servings, (s) => ({
      title: s.title,
      text: join(`Gekocht von ${name(s.cook)}`, s.note, s.ingredients),
    })),
    ...list("rezepte", wg.dishes, (d) => ({
      title: d.title,
      text: join("Rezept", d.ingredients, d.note),
    })),
    ...list("schluessel", wg.keys, (k) => ({
      title: k.title,
      text: join(
        "Schlüssel",
        ...k.holders.map(name),
        k.outside,
        k.spare && `Ersatz: ${k.spare}`,
        k.note,
      ),
    })),
    ...list("mitbewohnersuche", wg.candidates, (c) => ({
      title: c.name,
      text: join(
        "Interesse am Zimmer",
        c.day && shortDay(c.day),
        c.contact,
        c.note,
      ),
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
    ...list("miete", wg.payments, (p) => ({
      title: p.title,
      text: join("Zahlung", p.amount > 0 && formatEuro(p.amount), p.note),
    })),
    ...list("miete", wg.rent, (r) => ({
      title: r.title,
      text: join("Mietkosten", formatEuro(r.amount), r.note),
    })),
  ];
}

export function Search({ wg, pages }: { wg: Wg; pages: Page[] }) {
  const [query, setQuery] = useState("");
  const hits = search(query, [
    ...pages.map((p) => ({
      key: `tab-${p.id}`,
      tab: p.id,
      title: p.label,
      text: p.area ?? "",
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
      <div className="entries">
        {hits.slice(0, MAX_HITS).map((h) => (
          <a className="notice" key={h.key} href={`#${h.tab}`}>
            <span className="grow">
              <b>{h.title}</b>
              {h.text && <small className="lines">{h.text}</small>}
            </span>
            <small>{pages.find((p) => p.id === h.tab)?.label}</small>
          </a>
        ))}
      </div>
    </Card>
  );
}
