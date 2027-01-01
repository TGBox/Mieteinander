import type { Wg } from "./useWg";

type Ballot = { user: string; yes: boolean };

/** "Dafür: Alex · Dagegen: niemand" */
export function sayVotes(wg: Wg, votes: Ballot[]) {
  const names = (yes: boolean) =>
    votes
      .filter((v) => v.yes === yes)
      .map((v) => wg.users.find((u) => u.id === v.user)?.name ?? "Unbekannt")
      .join(", ") || "niemand";
  return `Dafür: ${names(true)} · Dagegen: ${names(false)}`;
}

export const VoteButtons = ({
  mine,
  onVote,
}: {
  mine: Ballot | undefined;
  onVote: (yes: boolean) => unknown;
}) => (
  <>
    <button
      className={mine?.yes ? "primary" : "secondary"}
      aria-pressed={mine?.yes === true}
      onClick={() => onVote(true)}
    >
      Dafür
    </button>
    <button
      className={mine && !mine.yes ? "primary" : "secondary"}
      aria-pressed={mine?.yes === false}
      onClick={() => onVote(false)}
    >
      Dagegen
    </button>
  </>
);
