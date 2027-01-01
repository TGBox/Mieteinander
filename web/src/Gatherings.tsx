import { type ReactNode, useState } from "react";
import { addDays, localToday } from "../../shared/dates";
import { GATHERINGS, sayTime } from "../../shared/gatherings";
import {
  type AgendaItem,
  type Answer,
  type Gathering,
  type GatheringDate,
  pb,
  type User,
} from "./api";
import { Cards } from "./Cards";
import { type Field, RecordForm } from "./forms";
import { PhotoList } from "./Photos";
import {
  Avatar,
  Card,
  DeleteButton,
  fullDay,
  Linked,
  longDay,
  when,
} from "./ui";
import type { Run, Wg } from "./useWg";

const ANSWERS: [Answer, string, string][] = [
  ["yes", "Bin dabei", "Dabei"],
  ["other", "Lieber anderer Tag", "Lieber anderer Tag"],
  ["no", "Bin verhindert", "Verhindert"],
];
const EVERY: [number, string][] = [
  [0, "Einmalig"],
  [1, "Jeden Monat"],
  [2, "Alle 2 Monate"],
  [3, "Alle 3 Monate"],
  [6, "Jedes halbe Jahr"],
  [12, "Jedes Jahr"],
];
const KEEP: [number, string][] = [
  [0, "Unbegrenzt"],
  [30, "30 Tage"],
  [90, "3 Monate"],
  [182, "Ein halbes Jahr"],
  [365, "Ein Jahr"],
];
/** An old cleaning without a summary finally moves to the past ones. */
const WAIT_DAYS = 30;
const MAX_PHOTOS = 6;

const note: Field = {
  name: "note",
  label: "Worum geht es? (optional)",
  type: "area",
  max: 1000,
};
const time: Field = {
  name: "time",
  label: "Uhrzeit, genau oder grob (optional)",
  max: 40,
  placeholder: "z. B. 19:00 oder abends",
};
const place: Field = {
  name: "place",
  label: "Wo? (optional)",
  max: 100,
  placeholder: "z. B. Wohnzimmer, Kino",
};
const title = (placeholder: string): Field => ({
  name: "title",
  label: "Titel",
  required: true,
  max: 100,
  placeholder,
});
const SERIES: Field[] = [
  { name: "every", label: "Wie oft?", type: "pick", options: EVERY },
  {
    name: "keep_days",
    label: "Zusammenfassung aufheben (danach wird sie gelöscht)",
    type: "pick",
    options: KEEP,
  },
];
const CLEANING: Field[] = [
  title("z. B. Frühjahrsputz"),
  { name: "day", label: "Wann?", type: "date", required: true },
  time,
  note,
  ...SERIES,
];
const MEETING: Field[] = [
  title("z. B. WG-Rat im Januar"),
  {
    name: "day",
    label: "Dein Terminvorschlag (leer: die anderen fragen)",
    type: "date",
  },
  time,
  note,
  {
    name: "agenda",
    label: "Punkte, einer pro Zeile (optional)",
    type: "area",
    max: 5000,
    placeholder: "Putzplan\nNebenkosten\nNeues Sofa",
  },
];
const PROPOSAL: Field[] = [
  { name: "day", label: "Tag", type: "date", required: true },
  time,
];

const ACTIVITY: Field[] = [
  title("z. B. Film schauen, zusammen weggehen"),
  {
    name: "day",
    label: "Dein Terminvorschlag (leer: die anderen fragen)",
    type: "date",
  },
  time,
  place,
  note,
  {
    name: "agenda",
    label: "Ideen oder Mitbringsel, eins pro Zeile (optional)",
    type: "area",
    max: 5000,
    placeholder: "Popcorn\nDecken",
  },
];
const FORMS = {
  cleaning: { fields: CLEANING, submit: "Großputz ankündigen" },
  meeting: { fields: MEETING, submit: "WG einladen" },
  activity: { fields: ACTIVITY, submit: "Vorschlagen" },
};

type Props = { wg: Wg; me: User; run: Run };

export const pageOf = (plan: Gathering) =>
  plan.kind === "activity" ? "aktivitaeten" : "treffen";
type PlanProps = Props & { plan: Gathering };

export const isPast = (plan: Gathering, today = localToday()) =>
  plan.day !== "" &&
  plan.day < today &&
  (plan.kind !== "cleaning" ||
    plan.reported_on !== "" ||
    plan.day < addDays(today, -WAIT_DAYS));

/** Dates of a gathering this person has not answered yet */
export const unanswered = (wg: Wg, plan: Gathering, user: string) =>
  wg.gatheringDates.filter(
    (d) =>
      d.gathering === plan.id &&
      !wg.gatheringAnswers.some((a) => a.date === d.id && a.user === user),
  );

export const tookPart = (wg: Wg, plan: Gathering, user: string) =>
  wg.gatheringAnswers.some(
    (a) => a.date === plan.chosen && a.user === user && a.answer === "yes",
  );

const nameOf = (wg: Wg, id: string) =>
  wg.users.find((u) => u.id === id)?.name ?? "Unbekannt";
const say = ({ day, time }: { day: string; time: string }) =>
  `${longDay(day)}${time ? ` ${sayTime(time)}` : ""}`;

/** A button that is replaced by its form while it is open */
function Opener({
  label,
  children,
}: {
  label: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return open ? (
    children(() => setOpen(false))
  ) : (
    <button className="secondary fit" onClick={() => setOpen(true)}>
      {label}
    </button>
  );
}

function DateRow({
  date,
  plan,
  leads,
  wg,
  me,
  run,
}: PlanProps & { date: GatheringDate; leads: boolean }) {
  const answers = wg.gatheringAnswers.filter((a) => a.date === date.id);
  const mine = answers.find((a) => a.user === me.id);
  const chosen = plan.chosen === date.id;
  const waiting = wg.users.filter((u) => !answers.some((a) => a.user === u.id));
  const choose = (answer: Answer) =>
    run(() =>
      mine
        ? pb.collection("gathering_answers").update(mine.id, { answer })
        : pb
            .collection("gathering_answers")
            .create({ date: date.id, user: me.id, answer }),
    );
  return (
    <div className="inset">
      <b>
        {say(date)}
        {chosen && <span className="tag">Geplant</span>}
      </b>
      {!plan.reported_on && (
        <div
          className="choices"
          role="group"
          aria-label={`Deine Antwort für ${say(date)}`}
        >
          {ANSWERS.map(([answer, label]) => (
            <button
              key={answer}
              aria-pressed={mine?.answer === answer}
              onClick={() => choose(answer)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {ANSWERS.map(([answer, , label]) => {
        const people = answers.filter((a) => a.answer === answer);
        return (
          people.length > 0 && (
            <small key={answer}>
              {label}: {people.map((a) => nameOf(wg, a.user)).join(", ")}
            </small>
          )
        );
      })}
      {waiting.length > 0 && !plan.reported_on && (
        <small>Es fehlen noch: {waiting.map((u) => u.name).join(", ")}</small>
      )}
      {!chosen && (
        <div className="buttons">
          {leads && (
            <button
              className="secondary"
              onClick={() =>
                run(() =>
                  pb
                    .collection("gatherings")
                    .update(plan.id, { chosen: date.id }),
                )
              }
            >
              Diesen Termin festlegen
            </button>
          )}
          {(leads || date.user === me.id) && (
            <DeleteButton
              what={`Vorschlag ${say(date)}`}
              onDelete={() =>
                run(() => pb.collection("gathering_dates").delete(date.id))
              }
            />
          )}
        </div>
      )}
    </div>
  );
}

function ItemRow({
  item,
  leads,
  wg,
  me,
  run,
}: Props & { item: AgendaItem; leads: boolean }) {
  const comments = wg.agendaComments.filter((c) => c.item === item.id);
  return (
    <li>
      <div className="row">
        <b className="grow">{item.title}</b>
        {(leads || item.created_by === me.id) && (
          <DeleteButton
            what={item.title}
            onDelete={() =>
              run(() => pb.collection("agenda_items").delete(item.id))
            }
          />
        )}
      </div>
      {comments.map((c) => (
        <div className="row" key={c.id}>
          <Avatar user={wg.users.find((u) => u.id === c.user)} />
          <div className="grow">
            <span className="lines">{c.text}</span>
            <small>
              {nameOf(wg, c.user)}, {when(c.created)}
            </small>
          </div>
          {c.user === me.id && (
            <DeleteButton
              what="Anmerkung"
              onDelete={() =>
                run(() => pb.collection("agenda_comments").delete(c.id))
              }
            />
          )}
        </div>
      ))}
      <Opener label="Anmerken">
        {(close) => (
          <RecordForm
            fields={[
              {
                name: "text",
                label: `Anmerkung zu „${item.title}“`,
                type: "area",
                required: true,
                max: 1000,
              },
            ]}
            onCancel={close}
            onSave={async ({ text }) => {
              const saved = await run(() =>
                pb
                  .collection("agenda_comments")
                  .create({ item: item.id, text }),
              );
              if (saved) close();
              return saved;
            }}
          />
        )}
      </Opener>
    </li>
  );
}

function Agenda({ plan, leads, wg, me, run }: PlanProps & { leads: boolean }) {
  const items = wg.agendaItems.filter((i) => i.gathering === plan.id);
  return (
    <>
      <h3>{plan.kind === "activity" ? "Ideen und Mitbringsel" : "Punkte"}</h3>
      {items.length === 0 && <p className="muted">Noch keine Einträge.</p>}
      {items.length > 0 && (
        <ol className="agenda-items">
          {items.map((i) => (
            <ItemRow
              key={i.id}
              item={i}
              leads={leads}
              wg={wg}
              me={me}
              run={run}
            />
          ))}
        </ol>
      )}
      <Opener
        label={
          plan.kind === "activity" ? "Idee hinzufügen" : "Punkt hinzufügen"
        }
      >
        {(close) => (
          <RecordForm
            fields={[
              {
                name: "title",
                label: "Neuer Eintrag",
                required: true,
                max: 200,
              },
            ]}
            submit="Hinzufügen"
            onCancel={close}
            onSave={({ title }) =>
              run(() =>
                pb
                  .collection("agenda_items")
                  .create({ gathering: plan.id, title }),
              )
            }
          />
        )}
      </Opener>
    </>
  );
}

/** Written together by those who took part, then sent to the others */
function Summary({ plan, wg, me, run }: PlanProps) {
  const notes = wg.gatheringNotes.filter((n) => n.gathering === plan.id);
  const there = tookPart(wg, plan, me.id);
  const expired =
    plan.reported_on !== "" &&
    plan.keep_days > 0 &&
    addDays(plan.reported_on, plan.keep_days) < localToday();
  return (
    <>
      <h3>Zusammenfassung</h3>
      {notes.map((n) => (
        <div className="row top" key={n.id}>
          <Avatar user={wg.users.find((u) => u.id === n.user)} />
          <div className="grow gap">
            {n.text && <span className="lines">{n.text}</span>}
            <PhotoList record={n} title={n.text || plan.title} />
            <small>{nameOf(wg, n.user)}</small>
          </div>
          {n.user === me.id && (
            <DeleteButton
              what="Eintrag"
              onDelete={() =>
                run(() => pb.collection("gathering_notes").delete(n.id))
              }
            />
          )}
        </div>
      ))}
      {expired ? (
        <p className="muted">
          Die Zusammenfassung wurde nach der festgelegten Zeit gelöscht.
        </p>
      ) : (
        <>
          {there ? (
            <RecordForm
              fields={[
                {
                  name: "text",
                  label: "Stichpunkt oder ganzer Text",
                  type: "area",
                  max: 3000,
                  placeholder: "z. B. Keller entrümpelt",
                },
                {
                  name: "photos",
                  label: "Bilder dazu (optional)",
                  type: "photos",
                  max: MAX_PHOTOS,
                },
              ]}
              submit="Hinzufügen"
              onSave={(values) =>
                run(() =>
                  pb
                    .collection("gathering_notes")
                    .create({ ...values, gathering: plan.id }),
                )
              }
            />
          ) : (
            notes.length === 0 && (
              <p className="muted">
                Die Zusammenfassung schreiben alle, die dabei waren. Warst du
                dabei, dann wähle oben „Bin dabei“.
              </p>
            )
          )}
          {there && !plan.reported_on && notes.length > 0 && (
            <button
              className="primary"
              onClick={() =>
                run(() =>
                  pb.send(`/api/wg/gatherings/${plan.id}/report`, {
                    method: "POST",
                  }),
                )
              }
            >
              Fertig, an die anderen schicken
            </button>
          )}
          {plan.reported_on && (
            <p className="muted">
              Verschickt am {fullDay(plan.reported_on)}
              {plan.keep_days > 0 &&
                `, einsehbar bis ${fullDay(addDays(plan.reported_on, plan.keep_days))}`}
            </p>
          )}
        </>
      )}
    </>
  );
}

function PlanBody({ plan, wg, me, run }: PlanProps) {
  const [proposing, setProposing] = useState(false);
  const [editing, setEditing] = useState(false);
  const leads = plan.created_by === me.id || plan.created_by === "";
  const cleaning = plan.kind === "cleaning";
  const begun = plan.day !== "" && plan.day <= localToday();
  const dates = wg.gatheringDates.filter(
    (d) =>
      d.gathering === plan.id &&
      // What was not chosen no longer matters afterwards
      (d.id === plan.chosen || !(plan.reported_on || isPast(plan))),
  );
  const wantsOther = wg.gatheringAnswers.some(
    (a) =>
      a.user === me.id &&
      a.answer === "other" &&
      dates.some((d) => d.id === a.date),
  );
  const proposed = dates.some((d) => d.user === me.id);
  const showForm = proposing || (wantsOther && !proposed);
  const every = EVERY.find(([months]) => months === plan.every)?.[1];
  const update = (values: Record<string, unknown>) =>
    run(() => pb.collection("gatherings").update(plan.id, values));

  return (
    <>
      <small>
        {[
          GATHERINGS[plan.kind],
          plan.place,
          plan.created_by && `von ${nameOf(wg, plan.created_by)}`,
          plan.every > 0 && every,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {plan.note && (
        <p className="lines">
          <Linked text={plan.note} />
        </p>
      )}
      {!plan.day && (
        <p>
          Der Termin ist noch offen.
          {dates.length === 0 && " Schlag einen vor."}
        </p>
      )}
      {dates.map((d) => (
        <DateRow
          key={d.id}
          date={d}
          plan={plan}
          leads={leads}
          wg={wg}
          me={me}
          run={run}
        />
      ))}
      {!plan.reported_on &&
        !isPast(plan) &&
        (showForm ? (
          <RecordForm
            fields={PROPOSAL}
            submit="Vorschlagen"
            onCancel={proposing ? () => setProposing(false) : undefined}
            onSave={async (values) => {
              const saved = await run(() =>
                pb
                  .collection("gathering_dates")
                  .create({ ...values, gathering: plan.id }),
              );
              if (saved) setProposing(false);
              return saved;
            }}
          />
        ) : (
          <button className="secondary fit" onClick={() => setProposing(true)}>
            Termin vorschlagen
          </button>
        ))}
      {!cleaning && (
        <Agenda plan={plan} leads={leads} wg={wg} me={me} run={run} />
      )}
      {cleaning && begun && <Summary plan={plan} wg={wg} me={me} run={run} />}
      {leads &&
        (editing ? (
          <RecordForm
            fields={[
              title(""),
              ...(plan.kind === "activity" ? [place] : []),
              note,
              ...(cleaning ? SERIES : []),
            ]}
            initial={plan}
            onCancel={() => setEditing(false)}
            onSave={async (values) => {
              const saved = await update(values);
              if (saved) setEditing(false);
              return saved;
            }}
          />
        ) : (
          <div className="buttons">
            <button
              className="link"
              aria-label={`${plan.title} ändern`}
              onClick={() => setEditing(true)}
            >
              Ändern
            </button>
            <DeleteButton
              what={plan.title}
              onDelete={() =>
                run(() => pb.collection("gatherings").delete(plan.id))
              }
            />
          </div>
        ))}
    </>
  );
}

export function Gatherings({
  wg,
  me,
  run,
  activities = false,
}: Props & { activities?: boolean }) {
  const [adding, setAdding] = useState<"" | Gathering["kind"]>("");
  const plans = wg.gatherings.filter(
    (g) => (g.kind === "activity") === activities,
  );
  const open = plans
    .filter((g) => !isPast(g))
    .sort((a, b) => (a.day || "9999").localeCompare(b.day || "9999"));
  const past = plans
    .filter((g) => isPast(g))
    .sort((a, b) => b.day.localeCompare(a.day));
  return (
    <Cards>
      <Card title="Neu planen">
        {adding ? (
          <RecordForm
            key={adding}
            fields={FORMS[adding].fields}
            initial={{ every: 0, keep_days: 0 }}
            submit={FORMS[adding].submit}
            onCancel={() => setAdding("")}
            onSave={async (values) => {
              const saved = await run(() =>
                pb.collection("gatherings").create({ ...values, kind: adding }),
              );
              if (saved) setAdding("");
              return saved;
            }}
          />
        ) : (
          <>
            <p className="muted">
              {activities
                ? "Film schauen, weggehen, kochen, Ausflug: Schlag etwas vor. Alle können zusagen, absagen oder einen anderen Tag vorschlagen."
                : "Alle können zusagen, absagen oder andere Termine vorschlagen. Ein wiederkehrender Großputz wird drei Wochen vorher neu angekündigt."}
            </p>
            <div className="buttons">
              {activities ? (
                <button
                  className="primary"
                  onClick={() => setAdding("activity")}
                >
                  Aktivität vorschlagen
                </button>
              ) : (
                <>
                  <button
                    className="secondary"
                    onClick={() => setAdding("cleaning")}
                  >
                    Großputz ankündigen
                  </button>
                  <button
                    className="secondary"
                    onClick={() => setAdding("meeting")}
                  >
                    WG-Treffen einberufen
                  </button>
                </>
              )}
            </div>
            {activities && (
              <p className="muted">
                Was in der Stadt los ist, steht unter{" "}
                <a href="#veranstaltungen">Partys &amp; Events</a>. Von dort
                kannst du es direkt der WG vorschlagen.
              </p>
            )}
          </>
        )}
      </Card>
      {open.map((g) => (
        <Card key={g.id} title={g.title}>
          <PlanBody plan={g} wg={wg} me={me} run={run} />
        </Card>
      ))}
      {past.length > 0 && (
        <Card title="Vergangene">
          {past.map((g) => (
            <details key={g.id}>
              <summary>
                {g.title}, {fullDay(g.day)}
              </summary>
              <div className="past">
                <PlanBody plan={g} wg={wg} me={me} run={run} />
              </div>
            </details>
          ))}
        </Card>
      )}
    </Cards>
  );
}
