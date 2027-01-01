import { localToday } from "../../shared/dates";
import { sayTime } from "../../shared/gatherings";
import { majorityOf } from "../../shared/votes";
import { type Candidate, pb, type User } from "./api";
import { Cards } from "./Cards";
import { type Field, RecordCard } from "./forms";
import { Linked, longDay } from "./ui";
import type { Run, Wg } from "./useWg";
import { sayVotes, VoteButtons } from "./Votes";

const CANDIDATE: Field[] = [
  { name: "name", label: "Name", required: true, max: 80 },
  {
    name: "contact",
    label: "Telefon, E-Mail oder Link zur Nachricht (optional)",
    max: 200,
  },
  { name: "day", label: "Besichtigung am (optional)", type: "date" },
  {
    name: "time",
    label: "Uhrzeit (optional)",
    max: 40,
    placeholder: "z. B. 18:00",
  },
  {
    name: "note",
    label: "Was sollten alle wissen? (optional)",
    type: "area",
    max: 1000,
    placeholder: "z. B. möchte ab März einziehen",
  },
];
const ORDER: Candidate["status"][] = ["accepted", "open", "declined"];

function CandidateRow({
  candidate: c,
  wg,
  me,
  run,
}: {
  candidate: Candidate;
  wg: Wg;
  me: User;
  run: Run;
}) {
  const votes = wg.candidateVotes.filter((v) => v.candidate === c.id);
  const mine = votes.find((v) => v.user === me.id);
  const vote = (yes: boolean) =>
    run(() =>
      mine
        ? pb.collection("candidate_votes").update(mine.id, { yes })
        : pb
            .collection("candidate_votes")
            .create({ candidate: c.id, user: me.id, yes }),
    );
  return (
    <div className="grow gap">
      <b>
        {c.name}
        {c.status !== "open" && (
          <span className="tag">
            {c.status === "accepted" ? "Ihr seid dafür" : "Ihr seid dagegen"}
          </span>
        )}
      </b>
      {c.day && (
        <span>
          {c.day < localToday() ? "Besichtigung war am" : "Besichtigung am"}{" "}
          {longDay(c.day)} {sayTime(c.time)}
        </span>
      )}
      {c.contact && (
        <small>
          <Linked text={c.contact} />
        </small>
      )}
      {c.note && <small className="lines">{c.note}</small>}
      <small>{sayVotes(wg, votes)}</small>
      <div className="buttons">
        <VoteButtons mine={mine} onVote={vote} />
      </div>
    </div>
  );
}

/** Who would like to move in, when they visit and what everyone thinks */
export function Candidates({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  return (
    <Cards>
      <RecordCard
        title="Wer zieht ein?"
        collection="candidates"
        rows={[...wg.candidates].sort(
          (a, b) =>
            ORDER.indexOf(a.status) - ORDER.indexOf(b.status) ||
            (a.day || "9999").localeCompare(b.day || "9999"),
        )}
        fields={CANDIDATE}
        run={run}
        nameOf={(c) => c.name}
        add="Interessenten eintragen"
        empty="Ist ein Zimmer frei? Sammelt hier, wer Interesse hat und wann die Besichtigung ist, und stimmt danach gemeinsam ab."
        render={(c) => <CandidateRow candidate={c} wg={wg} me={me} run={run} />}
      >
        <p className="muted">
          Ihr seid für jemanden, wenn{" "}
          {majorityOf(wg.household[0]?.majority).when}. Eure Stimme könnt ihr
          jederzeit ändern. Löscht die Angaben der anderen, sobald ihr euch
          entschieden habt. Die Checkliste für den Einzug steht unter{" "}
          <a href="#wg">Unsere WG</a>.
        </p>
      </RecordCard>
    </Cards>
  );
}
