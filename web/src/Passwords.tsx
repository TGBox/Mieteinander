import { type FormEvent, useEffect, useState } from "react";
import PocketBase, { BaseAuthStore } from "pocketbase";
import { Hint, messageOf, pb, type User } from "./api";
import { Card } from "./ui";
import type { Run, Wg } from "./useWg";

/** Somebody forgot the password and needs a code from the others */
export function PasswordHelp({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [codes, setCodes] = useState<Record<string, string>>({});
  if (wg.passwordResets.length === 0) return null;
  return (
    <Card title="Passwort vergessen" wide>
      {wg.passwordResets.map((r) => {
        const name = wg.users.find((u) => u.id === r.user)?.name ?? "Jemand";
        const mine = r.user === me.id;
        const code = codes[r.id];
        const decline = (
          <button
            className="link"
            onClick={() =>
              run(() => pb.collection("password_resets").delete(r.id))
            }
          >
            Ablehnen
          </button>
        );
        return (
          <div className="inset" key={r.id}>
            <b>
              {mine
                ? "Jemand möchte ein neues Passwort für dein Konto"
                : `${name} braucht ein neues Passwort`}
            </b>
            {mine ? (
              <p className="muted">
                Warst du das selbst, lass dir von jemandem aus der WG einen Code
                geben. Sonst lehn es ab.
              </p>
            ) : code ? (
              <>
                <strong className="big">
                  {code.slice(0, 4)} {code.slice(4)}
                </strong>
                <p className="muted">
                  Sag {name} den Code persönlich. Er gilt 30 Minuten und nur
                  einmal.
                </p>
              </>
            ) : (
              <p className="muted">
                Frag {name} zuerst selbst, ob das stimmt. Mit dem Code lässt
                sich das Konto übernehmen, deshalb erfahren alle davon.
              </p>
            )}
            <div className="buttons">
              {!mine && !code && (
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      const answer = await pb.send<{ code: string }>(
                        "/api/wg/password/code",
                        { method: "POST", body: { id: r.id } },
                      );
                      setCodes((old) => ({ ...old, [r.id]: answer.code }));
                    })
                  }
                >
                  Code anzeigen
                </button>
              )}
              {decline}
            </div>
          </div>
        );
      })}
    </Card>
  );
}

/** Remembers over a reload that it worked */
const CHANGED = "password-changed";

export function ChangePassword({ me }: { me: User }) {
  const [changed, setChanged] = useState(
    () => sessionStorage.getItem(CHANGED) !== null,
  );
  const [error, setError] = useState("");
  useEffect(() => sessionStorage.removeItem(CHANGED), []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const password = String(values.get("password"));
    setChanged(false);
    setError("");
    // The change makes the old session invalid. A second client does it, and answers
    // that still belong to the old session must not sign this device out.
    const other = new PocketBase(pb.baseURL, new BaseAuthStore());
    pb.autoClearAuthStore(false);
    try {
      const email = String(pb.authStore.record?.email ?? me.email);
      const users = other.collection("users");
      const oldPassword = String(values.get("oldPassword"));
      await users.authWithPassword(email, oldPassword).catch((e) => {
        throw e.status === 400
          ? new Hint("Das bisherige Passwort stimmt nicht.")
          : e;
      });
      await users.update(me.id, {
        oldPassword,
        password,
        passwordConfirm: password,
      });
      other.authStore.clear();
      const { token, record } = await users.authWithPassword(email, password);
      pb.authStore.save(token, record);
      // The live connection still belongs to the old session, so start afresh
      sessionStorage.setItem(CHANGED, "1");
      window.location.reload();
    } catch (e) {
      pb.autoClearAuthStore(true);
      setError(messageOf(e));
    }
  }
  return (
    <Card title="Passwort ändern">
      <form onSubmit={save}>
        <label>
          Bisheriges Passwort
          <input
            name="oldPassword"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <label>
          Neues Passwort (mindestens 10 Zeichen)
          <input
            name="password"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {changed && (
          <p role="status">
            Gespeichert. Deine anderen Geräte sind jetzt abgemeldet.
          </p>
        )}
        <button className="secondary fit">Passwort ändern</button>
      </form>
    </Card>
  );
}

/** Before signing in: ask for a code, then use it */
export function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    setBusy(true);
    setError("");
    try {
      if (!asked) {
        await pb.send("/api/wg/password/forgot", {
          method: "POST",
          body: { email },
        });
        setAsked(true);
      } else {
        const password = String(form.get("password"));
        await pb.send("/api/wg/password/reset", {
          method: "POST",
          body: { email, code: String(form.get("code")), password },
        });
        await pb.collection("users").authWithPassword(email, password);
      }
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  }
  return (
    <main className="auth">
      <div className="auth-inner">
        <p className="brand">Mieteinander</p>
        <h1>Passwort vergessen</h1>
        <form className="card" onSubmit={submit}>
          <p>
            {asked
              ? "Gibt es ein Konto mit dieser E-Mail, sehen die anderen aus der WG jetzt deine Anfrage unter „Unsere WG“. Lass dir den Code persönlich geben."
              : "Jemand aus der WG gibt dir einen Code, mit dem du ein neues Passwort festlegst."}
          </p>
          <label>
            E-Mail
            <input name="email" type="email" required autoComplete="email" />
          </label>
          {asked && (
            <>
              <label>
                Code
                <input
                  name="code"
                  required
                  maxLength={12}
                  autoComplete="off"
                  autoCapitalize="characters"
                />
              </label>
              <label>
                Neues Passwort (mindestens 10 Zeichen)
                <input
                  name="password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                />
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {asked ? "Neues Passwort speichern" : "Code anfordern"}
          </button>
          {!asked && (
            <button
              type="button"
              className="link"
              onClick={() => setAsked(true)}
            >
              Ich habe schon einen Code
            </button>
          )}
          <p className="muted">
            Kann dir niemand helfen, setzt die Person das Passwort zurück, die
            den Server betreut.
          </p>
        </form>
        <button type="button" className="link" onClick={onBack}>
          Zurück zur Anmeldung
        </button>
      </div>
    </main>
  );
}
