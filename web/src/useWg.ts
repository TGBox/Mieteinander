import { useCallback, useEffect, useState } from "react";
import { addDays, localToday, mondayOf } from "../../shared/dates";
import {
  type Absence,
  type Activity,
  type AgendaComment,
  type AgendaItem,
  type Balance,
  type Booking,
  type CalendarEvent,
  type CalendarLink,
  type Candidate,
  type CandidateVote,
  type Chore,
  type ChoreRun,
  type ChoreStep,
  type ChoreSwap,
  type Contact,
  type Contract,
  type Damage,
  type Dish,
  type Fact,
  type Feed,
  type Gathering,
  type GatheringAnswer,
  type GatheringDate,
  type GatheringNote,
  type GuestLink,
  type HouseDocument,
  type HouseKey,
  type Household,
  type Landlord,
  type LandlordNews,
  type Loan,
  type MailCheck,
  type MailItem,
  type Meal,
  messageOf,
  type Meter,
  type MeterReading,
  type Move,
  type MoveItem,
  type Notice,
  type NoticeSettings,
  type PasswordReset,
  type PaymentMark,
  type PaymentRecord,
  type OwnPlace,
  type Pin,
  type Poll,
  type PollVote,
  pb,
  type Proposal,
  type Purchase,
  type PurchaseItem,
  type RegularCost,
  type Rent,
  type Routine,
  type RuleHint,
  type Serving,
  type Stash,
  type Supply,
  type Task,
  type User,
  type Vote,
  type WasteDate,
} from "./api";
import { announce } from "./Toast";

export type Wg = {
  users: User[];
  chores: Chore[];
  runs: ChoreRun[];
  absences: Absence[];
  tasks: Task[];
  activity: Activity[];
  notices: Notice[];
  noticeSettings: NoticeSettings[];
  household: Household[];
  contacts: Contact[];
  facts: Fact[];
  rent: Rent[];
  waste: WasteDate[];
  payments: PaymentRecord[];
  marks: PaymentMark[];
  purchases: Purchase[];
  balances: Balance[];
  proposals: Proposal[];
  votes: Vote[];
  feeds: Feed[];
  supplies: Supply[];
  events: CalendarEvent[];
  damages: Damage[];
  landlordNews: LandlordNews[];
  documents: HouseDocument[];
  contracts: Contract[];
  meters: Meter[];
  readings: MeterReading[];
  bookings: Booking[];
  meals: Meal[];
  loans: Loan[];
  moves: Move[];
  moveItems: MoveItem[];
  dishes: Dish[];
  routines: Routine[];
  regularCosts: RegularCost[];
  polls: Poll[];
  pollVotes: PollVote[];
  pins: Pin[];
  guestLinks: GuestLink[];
  calendarLinks: CalendarLink[];
  places: OwnPlace[];
  ruleHints: RuleHint[];
  steps: ChoreStep[];
  mailChecks: MailCheck[];
  mail: MailItem[];
  gatherings: Gathering[];
  gatheringDates: GatheringDate[];
  gatheringAnswers: GatheringAnswer[];
  gatheringNotes: GatheringNote[];
  agendaItems: AgendaItem[];
  agendaComments: AgendaComment[];
  landlords: Landlord[];
  stashes: Stash[];
  passwordResets: PasswordReset[];
  purchaseItems: PurchaseItem[];
  servings: Serving[];
  swaps: ChoreSwap[];
  keys: HouseKey[];
  candidates: Candidate[];
  candidateVotes: CandidateVote[];
};

const since = () => addDays(mondayOf(localToday()), -28);
const all =
  <T>(collection: string, sort = "created,id", filter?: () => string) =>
  () =>
    pb.collection(collection).getFullList<T>({ sort, filter: filter?.() });
const latest =
  <T>(collection: string, count: number) =>
  () =>
    pb
      .collection(collection)
      .getList<T>(1, count, { sort: "-created", skipTotal: true })
      .then((page) => page.items);

type Source<T> = [collection: string, load: () => Promise<T>];
const SOURCES: { [K in keyof Wg]: Source<Wg[K]> } = {
  users: ["users", all("users")],
  chores: ["chores", all("chores")],
  runs: [
    "chore_runs",
    all("chore_runs", "week", () =>
      pb.filter("week >= {:since}", { since: since() }),
    ),
  ],
  absences: ["absences", all("absences", "from")],
  tasks: [
    "tasks",
    all("tasks", "done,created", () =>
      pb.filter("done = false || done_at >= {:since}", { since: since() }),
    ),
  ],
  activity: ["activity", latest("activity", 8)],
  notices: ["notices", latest("notices", 50)],
  noticeSettings: ["notice_settings", all("notice_settings", "id")],
  household: ["household", all("household", "id")],
  contacts: ["contacts", all("contacts", "-emergency,created,id")],
  facts: ["facts", all("facts")],
  rent: ["rent_items", all("rent_items", "-amount")],
  waste: [
    "waste_dates",
    all("waste_dates", "date,kind", () =>
      pb.filter("date >= {:today}", { today: localToday() }),
    ),
  ],
  payments: ["payments", all("payments")],
  marks: [
    "payment_marks",
    all("payment_marks", "due", () =>
      pb.filter("due >= {:since}", { since: addDays(localToday(), -400) }),
    ),
  ],
  purchases: ["purchases", latest("purchases", 100)],
  balances: ["balances", latest("balances", 12)],
  proposals: ["proposals", latest("proposals", 30)],
  votes: ["votes", latest("votes", 300)],
  feeds: ["feeds", all("feeds", "id")],
  supplies: ["supplies", all("supplies")],
  events: ["events", all("events", "from")],
  damages: ["damages", all("damages", "-created")],
  landlordNews: ["landlord_news", all("landlord_news", "-created")],
  documents: ["documents", all("documents", "title")],
  contracts: ["contracts", all("contracts", "title")],
  meters: ["meters", all("meters")],
  readings: ["readings", all("readings", "-day")],
  bookings: [
    "bookings",
    // Finished ones only matter while the laundry is still on the line
    all("bookings", "start", () =>
      pb.filter("end >= {:now} || (dry_hours > 0 && cleared = false)", {
        now: new Date(),
      }),
    ),
  ],
  meals: [
    "meals",
    all("meals", "day", () =>
      pb.filter("day >= {:today}", { today: localToday() }),
    ),
  ],
  loans: ["loans", all("loans", "-created")],
  moves: ["moves", all("moves", "-day")],
  moveItems: ["move_items", all("move_items", "position,created,id")],
  dishes: ["dishes", all("dishes", "title")],
  routines: ["routines", all("routines", "next_on,title")],
  regularCosts: ["regular_costs", all("regular_costs", "-amount")],
  polls: ["polls", latest("polls", 30)],
  pollVotes: ["poll_votes", latest("poll_votes", 300)],
  pins: ["pins", latest("pins", 50)],
  guestLinks: ["guest_links", all("guest_links")],
  calendarLinks: ["calendar_links", all("calendar_links", "id")],
  places: ["places", all("places", "name")],
  ruleHints: ["rule_hints", all("rule_hints", "-created")],
  steps: ["chore_steps", all("chore_steps")],
  mailChecks: ["mail_checks", latest("mail_checks", 2)],
  mail: [
    "mail_items",
    // Of what was collected only the latest matters
    async () => [
      ...(await all<MailItem>("mail_items", "-created", () =>
        pb.filter('state != "collected"'),
      )()),
      ...(
        await pb.collection("mail_items").getList<MailItem>(1, 5, {
          sort: "-arrived_on,-created",
          filter: 'state = "collected"',
          skipTotal: true,
        })
      ).items,
    ],
  ],
  gatherings: ["gatherings", all("gatherings")],
  gatheringDates: ["gathering_dates", all("gathering_dates", "day,time")],
  gatheringAnswers: ["gathering_answers", all("gathering_answers")],
  gatheringNotes: ["gathering_notes", all("gathering_notes")],
  agendaItems: ["agenda_items", all("agenda_items", "position,created,id")],
  agendaComments: ["agenda_comments", all("agenda_comments")],
  landlords: ["landlords", all("landlords")],
  stashes: ["stashes", all("stashes", "title")],
  passwordResets: ["password_resets", all("password_resets")],
  servings: ["servings", latest("servings", 20)],
  swaps: ["chore_swaps", all("chore_swaps")],
  keys: ["keys", all("keys", "title")],
  candidates: ["candidates", all("candidates")],
  candidateVotes: ["candidate_votes", all("candidate_votes")],
  purchaseItems: [
    "purchase_items",
    all("purchase_items", "-bought_on,-created", () =>
      pb.filter("bought_on >= {:since}", {
        since: addDays(localToday(), -180),
      }),
    ),
  ],
};
const KEYS = Object.keys(SOURCES) as (keyof Wg)[];

/** Loads the household state and keeps it current when another device changes something. */
export function useWg() {
  const [data, setData] = useState<Partial<Wg>>({});
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [asked] = useState(() => new Map<keyof Wg, number>());
  const [shown] = useState(() => new Map<keyof Wg, number>());

  const reload = useCallback(
    async (keys: (keyof Wg)[] = KEYS) => {
      try {
        const parts = await Promise.all(
          keys.map(async (key) => {
            const ticket = (asked.get(key) ?? 0) + 1;
            asked.set(key, ticket);
            return { key, ticket, value: await SOURCES[key][1]() };
          }),
        );
        // An older answer must not replace a newer one. This is only certain now, because
        // a newer one can arrive while the slowest list of this round is still loading.
        const fresh = parts.filter((p) => p.ticket > (shown.get(p.key) ?? 0));
        fresh.forEach((p) => shown.set(p.key, p.ticket));
        setData((old) => ({
          ...old,
          ...Object.fromEntries(fresh.map((p) => [p.key, p.value])),
        }));
        if (keys === KEYS) setLoadError("");
      } catch (e) {
        setLoadError(messageOf(e));
      }
    },
    [asked, shown],
  );

  useEffect(() => {
    let timer = 0;
    const changed = new Set<keyof Wg>();
    const soon = (keys: (keyof Wg)[]) => {
      keys.forEach((key) => changed.add(key));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = changed.size === KEYS.length ? KEYS : [...changed];
        changed.clear();
        void reload(next);
      }, 80);
    };
    const everything = () => soon(KEYS);
    const onVisible = () => {
      if (document.visibilityState === "visible") everything();
    };
    // PB_CONNECT also fires on every reconnect, so missed changes are reloaded.
    const subscriptions = [
      pb.realtime.subscribe("PB_CONNECT", everything),
      ...KEYS.map((key) =>
        pb.realtime.subscribe(`${SOURCES[key][0]}/*`, () => soon([key])),
      ),
    ];
    subscriptions.forEach((s) => s.catch(() => undefined));
    document.addEventListener("visibilitychange", onVisible);
    everything();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      subscriptions.forEach(
        (s) => void s.then((stop) => stop()).catch(() => undefined),
      );
    };
  }, [reload]);

  /** Runs a change and shows an error if it fails. "message" confirms that it worked. */
  const run = useCallback(
    async (
      change: () => Promise<unknown>,
      message?: string,
    ): Promise<boolean> => {
      try {
        await change();
        setError("");
        await reload();
        if (message) announce(message);
        return true;
      } catch (e) {
        setError(messageOf(e));
        return false;
      }
    },
    [reload],
  );

  const wg = KEYS.every((key) => data[key]) ? (data as Wg) : null;
  const clearError = () => {
    setError("");
    setLoadError("");
  };
  // Loading again must not take away the message about a change that failed
  return { wg, error: error || loadError, clearError, run };
}

export type Run = ReturnType<typeof useWg>["run"];
