export type Outcome = "open" | "accepted" | "declined";

/** How many have to agree. The first one applies until the household picks another. */
export const MAJORITIES = [
  {
    rule: "half",
    label: "Mehr als die Hälfte",
    when: "mehr als die Hälfte der Anwesenden dafür ist",
  },
  {
    rule: "two_thirds",
    label: "Mindestens zwei Drittel",
    when: "mindestens zwei Drittel der Anwesenden dafür sind",
  },
  {
    rule: "all",
    label: "Alle",
    when: "alle Anwesenden dafür sind",
  },
] as const;
export type Majority = (typeof MAJORITIES)[number]["rule"];

export const majorityOf = (rule: string | undefined) =>
  MAJORITIES.find((m) => m.rule === rule) ?? MAJORITIES[0];

const needed = (rule: Majority, voters: number) =>
  rule === "all"
    ? voters
    : rule === "two_thirds"
      ? Math.ceil((voters * 2) / 3)
      : Math.floor(voters / 2) + 1;

/**
 * The result of every vote in the app, except for polls.
 * Someone who is away may still vote and then counts as well.
 */
export function outcome(
  present: string[],
  votes: { user: string; yes: boolean }[],
  rule?: string,
): Outcome {
  const voters = new Set([...present, ...votes.map((v) => v.user)]).size;
  if (voters === 0) return "open";
  const need = needed(majorityOf(rule).rule, voters);
  const yes = votes.filter((v) => v.yes).length;
  const no = votes.length - yes;
  if (yes >= need) return "accepted";
  return voters - no < need ? "declined" : "open";
}
