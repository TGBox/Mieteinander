import PocketBase, { ClientResponseError, type RecordModel } from "pocketbase";
import type { Day } from "../../shared/dates";
import type { RentItem } from "../../shared/money";
import type { Kind, WasteKind } from "../../shared/notices";
import type { Mark, Payment } from "../../shared/payments";
import type { Outcome } from "../../shared/votes";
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
  avatar: string;
  phone: string;
  birthday: Day | "";
  emergency_name: string;
  emergency_phone: string;
  about: string;
};
export type Chore = RecordModel & { title: string; active: boolean };
export type ChoreRun = RecordModel & {
  chore: string;
  week: Day;
  assignee: string;
  done: boolean;
  done_by: string;
};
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
export type Household = RecordModel & {
  address: string;
  lat: number;
  lon: number;
  /** SWU stop numbers, separated by commas */
  bus_stops: string;
  wifi_name: string;
  wifi_password: string;
  wifi_security: Security;
  bank_manager: string;
};
export type Contact = RecordModel & {
  name: string;
  phone: string;
  note: string;
  emergency: boolean;
};
export type Fact = RecordModel & { label: string; value: string };
export type Rent = RecordModel & RentItem & { title: string; note: string };
export type WasteDate = RecordModel & { kind: WasteKind; date: Day };
export type PaymentRecord = RecordModel & Payment & { note: string };
export type PaymentMark = RecordModel & Mark;
export type Purchase = RecordModel & {
  title: string;
  amount: number;
  bought_on: Day;
  buyer: string;
  status: "logged" | "requested" | "paid" | "declined";
  note: string;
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
export type Feed = RecordModel & {
  name: string;
  data: WeatherDay[];
  fetched: string;
};

export type Supply = RecordModel & {
  title: string;
  note: string;
  keep: boolean;
  needed: boolean;
  marked_by: string;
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
  if (fields.includes("email"))
    return "Diese E-Mail ist ungültig oder schon vergeben.";
  if (fields.includes("password"))
    return "Das Passwort braucht mindestens 10 Zeichen.";
  return [400, 502].includes(error.status) && error.response.message
    ? error.response.message
    : "Das hat nicht geklappt.";
}
