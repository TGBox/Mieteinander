import PocketBase, { ClientResponseError, type RecordModel } from "pocketbase";
import type { Address } from "../../shared/address";
import type { WasteState } from "../../shared/collection";
import type { CityEvent } from "../../shared/events";
import type { Diet, FoodLabel, Habit } from "../../shared/food";
import type { Nearby, PlaceKind } from "../../shared/places";
import type { GatheringKind } from "../../shared/gatherings";
import type { Reading } from "../../shared/meters";
import type { Day } from "../../shared/dates";
import type { RentItem } from "../../shared/money";
import type { Kind, WasteKind } from "../../shared/notices";
import type { Mark, Payment } from "../../shared/payments";
import type { Majority, Outcome } from "../../shared/votes";
import type { WeatherDay } from "../../shared/weather";
import type { Security } from "../../shared/wifi";

export type Color = "petrol" | "apricot" | "indigo" | "mint" | "brick" | "plum";
export const COLORS: [Color, string][] = [
  ["petrol", "Petrol"],
  ["apricot", "Apricot"],
  ["indigo", "Indigo"],
  ["mint", "Mint"],
  ["brick", "Ziegel"],
  ["plum", "Pflaume"],
];
export type User = RecordModel & {
  name: string;
  color: Color;
  /** Own color of the person as #rrggbb. Empty means "color". */
  tint: string;
  /** Colors of the app for this person, empty for the usual ones */
  accent: string;
  highlight: string;
  avatar: string;
  phone: string;
  birthday: Day | "";
  emergency_name: string;
  emergency_phone: string;
  about: string;
  smokes: Habit;
  drinks: Habit;
  diets: Diet[];
  /** What does not fit into "diets" */
  diet_note: string;
  /** Blocks of the start page, separated by commas */
  start: string;
};
export type Chore = RecordModel & { title: string; active: boolean };
export type ChoreRun = RecordModel & {
  chore: string;
  week: Day;
  assignee: string;
  done: boolean;
  done_by: string;
  /** Ticked "chore_steps" */
  steps: string[];
};
/** Somebody asks "to" to take over "run", and may offer to do "back" in return */
export type ChoreSwap = RecordModel & {
  run: string;
  back: string;
  from: string;
  to: string;
};
/** Part of cleaning a room */
export type ChoreStep = RecordModel & { chore: string; title: string };
export type Absence = RecordModel & {
  user: string;
  from: Day;
  until: Day | "";
};
export type Task = RecordModel & {
  title: string;
  assignee: string;
  due_on: Day | "";
  done: boolean;
  done_by: string;
  created_by: string;
};
export type Activity = RecordModel & {
  actor: string;
  text: string;
  created: string;
};

export type NoticeSettings = RecordModel & {
  paused: boolean;
  off: Kind[];
  remind_hour: number;
  quiet_from: number;
  quiet_until: number;
};
export type Notice = RecordModel & {
  title: string;
  body: string;
  link: string;
  read: boolean;
  created: string;
};
export type Household = RecordModel &
  Address & {
    /** Put together by the server from the parts above */
    address: string;
    lat: number;
    lon: number;
    /** SWU stop numbers, separated by commas */
    bus_stops: string;
    wifi_name: string;
    wifi_password: string;
    wifi_security: Security;
    bank_manager: string;
    /** Who looks after the app. Empty means the oldest account. */
    admins: string[];
    majority: Majority | "";
    rules: string;
  };
export type Contact = RecordModel & {
  name: string;
  phone: string;
  note: string;
  emergency: boolean;
};
export type Fact = RecordModel & { label: string; value: string };
export type Rent = RecordModel & RentItem & { title: string; note: string };
export type Landlord = RecordModel &
  Address & {
    name: string;
    company: string;
    phone: string;
    mobile: string;
    email: string;
    note: string;
  };
/** Where something is kept */
export type Stash = RecordModel & {
  title: string;
  place: string;
  /** Where it goes afterwards */
  later: string;
  note: string;
  photos: string[];
};
export type WasteDate = RecordModel & {
  kind: WasteKind;
  date: Day;
  /** Empty if somebody entered it, otherwise fetched by the server */
  source: string;
};
export type PaymentRecord = RecordModel & Payment & { note: string };
export type PaymentMark = RecordModel &
  Mark & {
    /** What it was at that time. 0 if nobody knows. */
    amount: number;
  };
export type Category =
  "food" | "household" | "fixed" | "home" | "leisure" | "other";
export type RegularCost = RecordModel & {
  title: string;
  amount: number;
  category: Category | "";
  first_due: Day;
  every: number;
  note: string;
};
export type Purchase = RecordModel & {
  title: string;
  amount: number;
  bought_on: Day;
  buyer: string;
  status: "logged" | "requested" | "paid" | "declined" | "auto";
  category: Category | "";
  note: string;
  /** Pictures of the receipt */
  photos: string[];
};
/** One line of a receipt. Without a purchase it is private to "user". */
export type PurchaseItem = RecordModel & {
  purchase: string;
  user: string;
  title: string;
  amount: number;
  bought_on: Day;
};
export type Balance = RecordModel & {
  amount: number;
  note: string;
  created: string;
};
export type Proposal = RecordModel & {
  title: string;
  reason: string;
  amount: number;
  created_by: string;
  status: Outcome;
};
export type Vote = RecordModel & {
  proposal: string;
  user: string;
  yes: boolean;
};
/** Somebody who would like to move in */
export type Candidate = RecordModel & {
  name: string;
  contact: string;
  note: string;
  /** When they have a look at the flat */
  day: Day | "";
  time: string;
  /** What the votes say so far */
  status: Outcome;
  created_by: string;
};
export type CandidateVote = RecordModel & {
  candidate: string;
  user: string;
  yes: boolean;
};
export type HouseKey = RecordModel & {
  title: string;
  holders: string[];
  /** Somebody without an account */
  outside: string;
  /** Where another one is kept */
  spare: string;
  note: string;
};
/** What the server collects from outside, by name */
export type FeedData = {
  weather: WeatherDay[];
  waste: WasteState;
  places: Nearby;
  events: CityEvent[];
};
export type Feed = RecordModel & {
  name: keyof FeedData;
  data: unknown;
  fetched: string;
};
export const feedOf = <K extends keyof FeedData>(feeds: Feed[], name: K) =>
  feeds.find((f) => f.name === name) as
    (Feed & { data: FeedData[K] }) | undefined;

/** Added by the household itself */
export type OwnPlace = RecordModel & {
  name: string;
  kind: PlaceKind;
  phone: string;
  website: string;
  note: string;
};

export type Supply = RecordModel & {
  title: string;
  note: string;
  keep: boolean;
  needed: boolean;
  marked_by: string;
  /** Empty means the whole household */
  owner: string;
};
export type CalendarEvent = RecordModel & {
  title: string;
  kind: "visit" | "party" | "quiet" | "other";
  from: Day;
  until: Day;
  time: string;
  note: string;
  created_by: string;
};
export type Damage = RecordModel & {
  title: string;
  description: string;
  status: "open" | "reported" | "repair" | "done";
  reported_on: Day | "";
  photos: string[];
  created_by: string;
  created: string;
};
export type LandlordNews = RecordModel & {
  title: string;
  text: string;
  day: Day | "";
  created_by: string;
  created: string;
};

export type HouseDocument = RecordModel & {
  title: string;
  note: string;
  deadline: Day | "";
  remind_days: number;
  files: string[];
};
export type Contract = RecordModel & {
  title: string;
  provider: string;
  holders: string[];
  /** Someone without an account */
  outside: string;
  number: string;
  amount: number;
  every: number;
  starts_on: Day | "";
  ends_on: Day | "";
  cancel_by: Day | "";
  remind_days: number;
  document: string;
  note: string;
};
export type Meter = RecordModel & {
  title: string;
  /** Printed on the meter */
  number: string;
  place: string;
  unit: string;
};
export type MeterReading = RecordModel & Reading & { meter: string };
export type Booking = RecordModel & {
  what: "washer" | "bath";
  user: string;
  start: string;
  end: string;
  dry_hours: number;
  cleared: boolean;
};
export type Meal = RecordModel & {
  day: Day;
  title: string;
  note: string;
  cook: string;
  eaters: string[];
  /** One per line */
  ingredients: string;
};
export type Dish = RecordModel & {
  title: string;
  ingredients: string;
  steps: string;
  note: string;
  /** Only the author gets to see it */
  private: boolean;
  created_by: string;
  /** Whose favorite it is */
  fans: string[];
};
/** Food that is ready and can be shared */
export type Serving = RecordModel & {
  title: string;
  cook: string;
  /** The recipe, which can be private to the cook */
  dish: string;
  /** One per line */
  ingredients: string;
  labels: FoodLabel[];
  note: string;
  /** How many others can eat, 0 if nobody counted */
  portions: number;
  eaters: string[];
  done: boolean;
  photos: string[];
  created: string;
};
export type Routine = RecordModel & {
  title: string;
  days: number;
  next_on: Day;
  /** Empty means whoever has time */
  assignee: string;
  rotate: boolean;
  /** The room it belongs to, if any */
  chore: string;
  last_on: Day | "";
};
export type Poll = RecordModel & {
  title: string;
  /** One per line */
  options: string;
  multiple: boolean;
  closed: boolean;
  created_by: string;
};
export type PollVote = RecordModel & {
  poll: string;
  user: string;
  /** Positions in "options", separated by commas */
  choices: string;
};
export type Pin = RecordModel & {
  text: string;
  until: Day | "";
  created_by: string;
  created: string;
};
/** Somebody needs a new password. The code itself never leaves the server. */
export type PasswordReset = RecordModel & { user: string; helper: string };
/** Only the person it was sent to gets to see it */
export type RuleHint = RecordModel & {
  rule: string;
  note: string;
  /** Empty if anonymous or if the person has moved out */
  sender: string;
  anonymous: boolean;
  created: string;
};
export type GuestLink = RecordModel & {
  title: string;
  token: string;
  until: Day | "";
};
export type CalendarLink = RecordModel & { token: string };
export type Loan = RecordModel & {
  title: string;
  owner: string;
  borrower: string;
  outside: string;
  back_on: Day | "";
  returned: boolean;
};
export type Move = RecordModel & {
  name: string;
  kind: "in" | "out";
  day: Day;
  note: string;
};
export type MoveItem = RecordModel & {
  move: string;
  title: string;
  done: boolean;
  done_by: string;
};

/** The letterbox was emptied. At most one per day. */
export type MailCheck = RecordModel & {
  day: Day;
  user: string;
  created: string;
};
export type MailItem = RecordModel & {
  /** Who it is for */
  user: string;
  kind: "letter" | "parcel";
  state: "expected" | "waiting" | "collected";
  title: string;
  note: string;
  /** When the delivery is expected, empty if nobody announced it */
  day: Day;
  time_from: string;
  time_until: string;
  /** Who will be there to take it */
  home: string[];
  photos: string[];
  created_by: string;
  arrived_by: string;
  arrived_on: Day | "";
};

export type Gathering = RecordModel & {
  kind: GatheringKind;
  title: string;
  /** Only for activities */
  place: string;
  note: string;
  /** The planned one of its "gathering_dates", empty while open */
  chosen: string;
  day: Day | "";
  /** Exact or rough, such as "19:00" or "abends" */
  time: string;
  /** Months until the next one, 0 for a single one */
  every: number;
  /** Days until the summary is deleted, 0 for never */
  keep_days: number;
  reported_on: Day | "";
  created_by: string;
};
export type GatheringDate = RecordModel & {
  gathering: string;
  day: Day;
  time: string;
  user: string;
};
export type Answer = "yes" | "other" | "no";
export type GatheringAnswer = RecordModel & {
  date: string;
  user: string;
  answer: Answer;
};
export type GatheringNote = RecordModel & {
  gathering: string;
  user: string;
  text: string;
  photos: string[];
};
export type AgendaItem = RecordModel & {
  gathering: string;
  title: string;
  created_by: string;
};
export type AgendaComment = RecordModel & {
  item: string;
  user: string;
  text: string;
  created: string;
};

/** The only record in "household", created by the migration */
export const HOUSEHOLD = "unserewohnung00";

/** An error whose text is meant for the person using the app */
export class Hint extends Error {}

export const pb = new PocketBase(window.location.origin);
pb.autoCancellation(false);

export function messageOf(error: unknown): string {
  if (error instanceof Hint) return error.message;
  if (!(error instanceof ClientResponseError)) return "Das hat nicht geklappt.";
  if (error.status === 0) return "Keine Verbindung zum Server.";
  if (error.status === 429)
    return "Zu viele Versuche. Warte kurz und probier es noch einmal.";
  if (error.status === 403)
    return error.response.message || "Das darfst du nicht.";
  const fields = Object.keys(error.response.data ?? {});
  if (fields.includes("avatar") || fields.includes("photos"))
    return "Das Bild ist zu groß oder hat ein unbekanntes Format.";
  if (fields.includes("files"))
    return "Erlaubt sind PDF-Dateien und Fotos bis 10 MB.";
  if (fields.includes("email"))
    return "Diese E-Mail ist ungültig oder schon vergeben.";
  if (fields.includes("oldPassword"))
    return "Das bisherige Passwort stimmt nicht.";
  if (fields.includes("password"))
    return "Das Passwort braucht mindestens 10 Zeichen.";
  return [400, 502].includes(error.status) && error.response.message
    ? error.response.message
    : "Das hat nicht geklappt.";
}
