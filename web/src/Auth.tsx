import { type FormEvent, useState } from "react";
import { messageOf, pb } from "./api";
import { ForgotPassword } from "./Passwords";
import { ColorPicker, readColor } from "./Colors";

export function Auth() {
  const [isNew, setIsNew] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const email = text("email").trim(),
      password = text("password");
    setBusy(true);
    setError("");
    try {
      if (isNew) {
        await pb.collection("users").create({
          name: text("name").trim(),
          email,
          password,
          passwordConfirm: password,
          ...readColor(form),
          inviteCode: text("inviteCode"),
        });
      }
      await pb.collection("users").authWithPassword(email, password);
    } catch (e) {
      const wrongLogin =
        !isNew &&
        typeof e === "object" &&
        e !== null &&
        "status" in e &&
        e.status === 400;
      setError(
        wrongLogin ? "E-Mail oder Passwort stimmt nicht." : messageOf(e),
      );
      setBusy(false);
    }
  }

  if (forgot) return <ForgotPassword onBack={() => setForgot(false)} />;
  return (
    <main className="auth">
      <div className="auth-inner">
        <p className="brand">Mieteinander</p>
        <h1>{isNew ? "Willkommen in der WG" : "Schön, dass du da bist"}</h1>
        <form className="card" onSubmit={submit}>
          {isNew && (
            <label>
              Dein Name
              <input name="name" required maxLength={40} autoComplete="name" />
            </label>
          )}
          <label>
            E-Mail
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Passwort
            <input
              name="password"
              type="password"
              required
              minLength={isNew ? 10 : undefined}
              autoComplete={isNew ? "new-password" : "current-password"}
            />
          </label>
          {isNew && (
            <>
              <ColorPicker />
              <label>
                Einladungscode
                <input name="inviteCode" required autoComplete="off" />
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {isNew ? "Konto erstellen" : "Anmelden"}
          </button>
        </form>
        {!isNew && (
          <button
            type="button"
            className="link"
            onClick={() => setForgot(true)}
          >
            Passwort vergessen?
          </button>
        )}
        <button
          type="button"
          className="link"
          onClick={() => {
            setIsNew(!isNew);
            setError("");
          }}
        >
          {isNew
            ? "Ich habe schon ein Konto"
            : "Neues Konto mit Einladungscode"}
        </button>
      </div>
    </main>
  );
}
