import { useState } from "react";
import { localToday } from "../../shared/dates";
import { choicesOf, linesOf } from "../../shared/lists";
import { pb, type Poll, type User } from "./api";
import { type Field, RecordForm } from "./forms";
import { Rules } from "./Household";
import { MyHints, SendHint } from "./RuleHints";
import { Avatar, Card, DeleteButton, shortDay, when } from "./ui";
import type { Run, Wg } from "./useWg";

const PIN: Field[] = [
  {
    name: "text",
    label: "Nachricht an alle",
    type: "area",
    required: true,
    max: 1000,
    placeholder: "z. B. Paket für uns liegt bei den Nachbarn im 2. Stock",
  },
  { name: "until", label: "Hängt bis (optional)", type: "date" },
];
const POLL: Field[] = [
  {
    name: "title",
    label: "Frage",
    required: true,
    max: 150,
    placeholder: "z. B. Wann ist WG-Abend?",
  },
  {
    name: "options",
    label: "Antworten, eine pro Zeile",
    type: "area",
    required: true,
    max: 1500,
    placeholder: "Freitag, 19 Uhr\nSamstag, 18 Uhr\nSonntag zum Brunch",
  },
  { name: "multiple", label: "Mehrere Antworten möglich", type: "check" },
];
const SHORT_COUNT = 3;

type Props = { wg: Wg; me: User; run: Run };

export function Pins({
  wg,
  me,
  run,
  short = false,
}: Props & { short?: boolean }) {
  const [adding, setAdding] = useState(false);
  const today = localToday();
  const current = wg.pins.filter((p) => !p.until || p.until >= today);
  if (short && current.length === 0) return null;
  return (
    <Card title="Pinnwand">
      {current.length === 0 && (
        <p className="muted">Gerade hängt hier nichts.</p>
      )}
      {current.slice(0, short ? SHORT_COUNT : undefined).map((p) => {
        const author = wg.users.find((u) => u.id === p.created_by);
        return (
          <div className="row top" key={p.id}>
            <Avatar user={author} />
            <div className="grow">
              <span className="lines">{p.text}</span>
              <small>
                {author?.name ?? "Unbekannt"}, {when(p.created)}
                {p.until && `, hängt bis ${shortDay(p.until)}`}
              </small>
            </div>
            {!short && p.created_by === me.id && (
              <DeleteButton
                what="Nachricht"
                label="Abnehmen"
                onDelete={() => run(() => pb.collection("pins").delete(p.id))}
              />
            )}
          </div>
        );
      })}
      {short ? (
        <a href="#pinnwand">Zur Pinnwand</a>
      ) : adding ? (
        <RecordForm
          fields={PIN}
          submit="Anpinnen"
          onCancel={() => setAdding(false)}
          onSave={async (values) => {
            const saved = await run(() => pb.collection("pins").create(values));
            if (saved) setAdding(false);
            return saved;
          }}
        />
      ) : (
        <button className="primary" onClick={() => setAdding(true)}>
          Nachricht anpinnen
        </button>
      )}
    </Card>
  );
}

function PollCard({ poll, wg, me, run }: Props & { poll: Poll }) {
  const options = linesOf(poll.options);
  const votes = wg.pollVotes.filter((v) => v.poll === poll.id);
  const mine = votes.find((v) => v.user === me.id);
  const chosen = choicesOf(mine?.choices ?? "");
  const votersOf = (index: number) =>
    votes.filter((v) => choicesOf(v.choices).includes(index));
  const most = Math.max(...options.map((_, i) => votersOf(i).length));
  const nameOf = (id: string) =>
    wg.users.find((u) => u.id === id)?.name ?? "Unbekannt";
  const waiting = wg.users.filter((u) => !votes.some((v) => v.user === u.id));

  const toggle = (index: number) => {
    const rest = chosen.filter((c) => c !== index);
    const next = chosen.includes(index)
      ? rest
      : poll.multiple
        ? [...rest, index]
        : [index];
    const choices = next.join(",");
    return run(() =>
      mine
        ? pb.collection("poll_votes").update(mine.id, { choices })
        : pb
            .collection("poll_votes")
            .create({ poll: poll.id, user: me.id, choices }),
    );
  };

  return (
    <Card title={poll.title}>
      <small>
        Von {nameOf(poll.created_by)}
        {poll.closed
          ? ", beendet"
          : poll.multiple && ", mehrere Antworten möglich"}
      </small>
      {options.map((option, index) => {
        const voters = votersOf(index);
        const leads = most > 0 && voters.length === most;
        return (
          <label className="poll" key={option}>
            <span className="row">
              <input
                type={poll.multiple ? "checkbox" : "radio"}
                name={poll.id}
                checked={chosen.includes(index)}
                disabled={poll.closed}
                onChange={() => toggle(index)}
              />
              <span className="grow">
                <b>{option}</b>
                {voters.length > 0 && (
                  <small>{voters.map((v) => nameOf(v.user)).join(", ")}</small>
                )}
              </span>
              <span className={`chip ${leads ? "good" : ""}`}>
                {voters.length}
              </span>
            </span>
          </label>
        );
      })}
      {!poll.closed && waiting.length > 0 && (
        <p className="muted">
          Es fehlen noch: {waiting.map((u) => u.name).join(", ")}
        </p>
      )}
      {poll.created_by === me.id && (
        <div className="buttons">
          <button
            className="secondary"
            onClick={() =>
              run(() =>
                pb
                  .collection("polls")
                  .update(poll.id, { closed: !poll.closed }),
              )
            }
          >
            {poll.closed ? "Wieder öffnen" : "Beenden"}
          </button>
          <DeleteButton
            what={poll.title}
            onDelete={() => run(() => pb.collection("polls").delete(poll.id))}
          />
        </div>
      )}
    </Card>
  );
}

export function Board({ wg, me, run }: Props) {
  const home = wg.household[0];
  const polls = [
    ...wg.polls.filter((p) => !p.closed),
    ...wg.polls.filter((p) => p.closed),
  ];
  return (
    <div className="cards">
      <MyHints wg={wg} run={run} />
      <Pins wg={wg} me={me} run={run} />
      {home && <Rules home={home} run={run} />}
      <SendHint wg={wg} me={me} />
      <Card title="Neue Umfrage">
        <RecordForm
          className=""
          fields={POLL}
          submit="Umfrage starten"
          onSave={(values) => run(() => pb.collection("polls").create(values))}
        />
      </Card>
      {polls.map((p) => (
        <PollCard key={p.id} poll={p} wg={wg} me={me} run={run} />
      ))}
    </div>
  );
}
