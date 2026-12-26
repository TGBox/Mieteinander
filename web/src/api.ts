import PocketBase, { ClientResponseError, type RecordModel } from "pocketbase";
import type { Day } from "../../shared/dates";

export type Color = "petrol" | "apricot" | "indigo" | "mint" | "brick" | "plum";
export type User = RecordModel & { name: string; color: Color };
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

export const pb = new PocketBase(window.location.origin);
pb.autoCancellation(false);

export function messageOf(error: unknown): string {
  if (!(error instanceof ClientResponseError)) return "Das hat nicht geklappt.";
  if (error.status === 0) return "Keine Verbindung zum Server.";
  if (error.status === 429)
    return "Zu viele Versuche. Warte kurz und probier es noch einmal.";
  if (error.status === 403)
    return error.response.message || "Das darfst du nicht.";
  const fields = Object.keys(error.response.data ?? {});
  if (fields.includes("email"))
    return "Diese E-Mail ist ungültig oder schon vergeben.";
  if (fields.includes("password"))
    return "Das Passwort braucht mindestens 10 Zeichen.";
  return error.status === 400 && error.response.message
    ? error.response.message
    : "Das hat nicht geklappt.";
}
