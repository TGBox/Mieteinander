export type Outcome = "open" | "accepted" | "declined";

/**
 * More than half of the people who are there have to agree.
 * Someone who is away may still vote and then counts as well.
 */
export function outcome(
  present: string[],
  votes: { user: string; yes: boolean }[],
): Outcome {
  const voters = new Set([...present, ...votes.map((v) => v.user)]).size;
  const yes = votes.filter((v) => v.yes).length;
  const no = votes.length - yes;
  if (yes * 2 > voters) return "accepted";
  return no * 2 >= voters ? "declined" : "open";
}
