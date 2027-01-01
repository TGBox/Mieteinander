import { useState } from "react";
import { linesOf } from "../../shared/lists";
import { messageOf, pb, type User } from "./api";
import { RecordForm } from "./forms";
import { Avatar, Card, DeleteButton, when } from "./ui";
import type { Run, Wg } from "./useWg";

/** Hints about house rules that were sent to me. Nobody else sees them. */
export function MyHints({ wg, run }: { wg: Wg; run: Run }) {
  if (wg.ruleHints.length === 0) return null;
  return (
    <Card title="Hinweise an dich">
      <p className="muted">Nur du siehst sie.</p>
      {wg.ruleHints.map((h) => {
        const sender = wg.users.find((u) => u.id === h.sender);
        return (
          <div className="row top" key={h.id}>
            <Avatar user={sender} />
            <div className="grow">
              <b>{h.rule}</b>
              {h.note && <span className="lines">{h.note}</span>}
              <small>
                {h.anonymous ? "Anonym" : (sender?.name ?? "Ausgezogen")},{" "}
                {when(h.created)}
              </small>
            </div>
            <DeleteButton
              what="Hinweis"
              onDelete={() =>
                run(() => pb.collection("rule_hints").delete(h.id))
              }
            />
          </div>
        );
      })}
    </Card>
  );
}

export function SendHint({ wg, me }: { wg: Wg; me: User }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const rules = linesOf(wg.household[0]?.rules ?? "");
  const others = wg.users.filter((u) => u.id !== me.id);
  if (others.length === 0) return null;

  // Not through run(), which reloads everything: the server log would then show
  // whose device became busy right after an anonymous hint.
  const send = async (values: Record<string, unknown>) => {
    try {
      await pb.send("/api/wg/rule-hints", { method: "POST", body: values });
    } catch (e) {
      setError(messageOf(e));
      return false;
    }
    setError("");
    setSentTo(others.find((u) => u.id === values.user)?.name ?? "");
    setOpen(false);
    return true;
  };

  return (
    <Card title="Auf eine Regel hinweisen">
      {rules.length === 0 ? (
        <p className="muted">
          Schreibt zuerst eure Hausregeln auf, dann könnt ihr hier darauf
          hinweisen.
        </p>
      ) : (
        <>
          <p className="muted">
            Der Hinweis geht nur an die Person, die du auswählst.
          </p>
          {sentTo && !open && (
            <p role="status">Dein Hinweis an {sentTo} ist verschickt.</p>
          )}
          {open ? (
            <>
              <RecordForm
                fields={[
                  {
                    name: "user",
                    label: "An wen?",
                    type: "user",
                    required: true,
                    empty: "Bitte auswählen",
                  },
                  {
                    name: "rule",
                    label: "Welche Regel?",
                    type: "choice",
                    options: rules.map((r) => [r, r]),
                  },
                  {
                    name: "note",
                    label: "Nachricht (optional)",
                    type: "area",
                    max: 500,
                    placeholder: "z. B. Gestern war es nach 23 Uhr noch laut",
                  },
                  {
                    name: "anonymous",
                    label: "Anonym senden",
                    type: "check",
                  },
                ]}
                users={others}
                submit="Hinweis senden"
                message="Hinweis verschickt"
                onSave={send}
                onCancel={() => {
                  setError("");
                  setOpen(false);
                }}
              />
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              <small>
                Bei anonymen Hinweisen speichert die App nicht, von wem sie
                sind. Achte darauf, dass deine Nachricht dich nicht verrät.
                {others.length === 1 &&
                  " Ihr seid nur zu zweit, da ist trotzdem klar, von wem er kommt."}
              </small>
            </>
          ) : (
            <button className="secondary" onClick={() => setOpen(true)}>
              Hinweis schreiben
            </button>
          )}
        </>
      )}
    </Card>
  );
}
