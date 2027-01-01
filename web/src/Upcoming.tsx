import { addDays, localToday } from "../../shared/dates";
import { sayTime } from "../../shared/gatherings";
import { formatEuro } from "../../shared/money";
import { wasteLabel } from "../../shared/notices";
import { amountFor, concerns, nextDue } from "../../shared/payments";
import type { User } from "./api";
import { paymentsOf } from "./Rent";
import { isPast, pageOf, tookPart, unanswered } from "./Gatherings";
import { isFresh, isFull } from "./Servings";
import { Card, shortDay } from "./ui";
import type { Wg } from "./useWg";

/** What needs attention in the next days. Hidden when there is nothing. */
export function Upcoming({ wg, me }: { wg: Wg; me: User }) {
  const today = localToday();
  const tomorrow = addDays(today, 1);
  const items: { key: string; tab: string; title: string; info: string }[] = [];

  for (const r of wg.passwordResets)
    items.push({
      key: r.id,
      tab: "wg",
      title:
        r.user === me.id
          ? "Neues Passwort für dein Konto angefordert"
          : `${wg.users.find((u) => u.id === r.user)?.name ?? "Jemand"} hat das Passwort vergessen`,
      info: r.user === me.id ? "Warst du das?" : "braucht einen Code von dir",
    });
  for (const s of wg.swaps)
    if (s.to === me.id)
      items.push({
        key: s.id,
        tab: "aufgaben",
        title: `${wg.users.find((u) => u.id === s.from)?.name ?? "Jemand"} möchte einen Putzdienst abgeben`,
        info: "Deine Antwort fehlt noch",
      });
  for (const w of wg.waste)
    if (w.date <= addDays(today, 2))
      items.push({
        key: w.id,
        tab: "infos",
        title: wasteLabel(w.kind),
        info:
          w.date === today
            ? "wird heute abgeholt"
            : w.date === tomorrow
              ? "wird morgen abgeholt, heute Abend rausstellen"
              : "wird übermorgen abgeholt",
      });
  for (const r of wg.routines)
    if (r.next_on <= today && (!r.assignee || r.assignee === me.id))
      items.push({
        key: r.id,
        tab: "aufgaben",
        title: r.title,
        info: r.assignee ? "bist du wieder dran" : "ist wieder dran",
      });
  const missing = wg.supplies.filter(
    (s) => s.needed && (!s.owner || s.owner === me.id),
  );
  if (missing.length > 0)
    items.push({
      key: "supplies",
      tab: "einkauf",
      title: "Einkaufsliste",
      info: missing.map((s) => s.title).join(", "),
    });
  for (const e of [
    ...wg.events,
    ...wg.landlordNews.map((n) => ({ ...n, from: n.day, until: n.day })),
  ])
    if (e.from && e.from <= addDays(today, 2) && e.until >= today)
      items.push({
        key: e.id,
        tab: "kalender",
        title: e.title,
        info:
          e.from <= today
            ? "heute"
            : e.from === tomorrow
              ? "morgen"
              : "übermorgen",
      });
  for (const g of wg.gatherings) {
    if (isPast(g, today)) continue;
    const add = (info: string) =>
      items.push({ key: g.id, tab: pageOf(g), title: g.title, info });
    if (g.kind === "cleaning" && g.day && g.day <= today && !g.reported_on) {
      if (tookPart(wg, g, me.id)) {
        add("Die Zusammenfassung fehlt noch");
        continue;
      }
    }
    if (g.day && g.day < today) continue;
    if (unanswered(wg, g, me.id).length > 0) add("Deine Antwort fehlt noch");
    else if (g.day === today || g.day === tomorrow)
      add(
        [g.day === today ? "heute" : "morgen", sayTime(g.time)]
          .filter(Boolean)
          .join(" "),
      );
  }
  for (const s of wg.servings)
    if (s.cook !== me.id && isFresh(s))
      items.push({
        key: s.id,
        tab: "mitessen",
        title: `${wg.users.find((u) => u.id === s.cook)?.name ?? "Jemand"} hat gekocht: ${s.title}`,
        info: s.eaters.includes(me.id)
          ? "Du isst mit"
          : isFull(s)
            ? "Alles schon vergeben"
            : "Isst du mit?",
      });
  for (const m of wg.meals)
    if (m.day === today)
      items.push({
        key: m.id,
        tab: "kochen",
        title: `Heute gibt es ${m.title}`,
        info:
          m.cook === me.id
            ? "Du kochst"
            : m.eaters.includes(me.id)
              ? "Du isst mit"
              : "Isst du mit?",
      });
  for (const p of paymentsOf(wg)) {
    const due = concerns(p, me.id) && nextDue(p, me.id, wg.marks, today);
    if (due && due <= addDays(today, Math.max(p.remind_days, 1)))
      items.push({
        key: p.id,
        tab: "miete",
        title: `${p.title}${amountFor(p, me.id) ? `, ${formatEuro(amountFor(p, me.id))}` : ""}`,
        info: `fällig am ${shortDay(due)}`,
      });
  }
  for (const p of wg.polls)
    if (
      !p.closed &&
      !wg.pollVotes.some((v) => v.poll === p.id && v.user === me.id)
    )
      items.push({
        key: p.id,
        tab: "pinnwand",
        title: p.title,
        info: "Umfrage, deine Antwort fehlt noch",
      });
  for (const p of wg.proposals)
    if (
      p.status === "open" &&
      !wg.votes.some((v) => v.proposal === p.id && v.user === me.id)
    )
      items.push({
        key: p.id,
        tab: "kasse",
        title: p.title,
        info: "Deine Stimme fehlt noch",
      });
  for (const c of wg.candidates)
    if (c.day === today || c.day === tomorrow)
      items.push({
        key: c.id,
        tab: "mitbewohnersuche",
        title: `Besichtigung mit ${c.name}`,
        info: [c.day === today ? "heute" : "morgen", sayTime(c.time)]
          .filter(Boolean)
          .join(" "),
      });
    else if (
      c.status === "open" &&
      c.day < today &&
      !wg.candidateVotes.some((v) => v.candidate === c.id && v.user === me.id)
    )
      items.push({
        key: c.id,
        tab: "mitbewohnersuche",
        title: c.name,
        info: "Zimmer frei, deine Stimme fehlt noch",
      });
  if (wg.household[0]?.bank_manager === me.id)
    for (const p of wg.purchases)
      if (p.status === "requested")
        items.push({
          key: p.id,
          tab: "kasse",
          title: `${formatEuro(p.amount)} für ${p.title}`,
          info: `${wg.users.find((u) => u.id === p.buyer)?.name ?? "Jemand"} wartet auf das Geld`,
        });

  if (items.length === 0) return null;
  return (
    <Card title="Steht an">
      {items.map((i) => (
        <a className="notice" key={i.key} href={`#${i.tab}`}>
          <span className="grow">
            <b>{i.title}</b>
            <small>{i.info}</small>
          </span>
        </a>
      ))}
    </Card>
  );
}
