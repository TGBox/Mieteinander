import { type FormEvent, useState } from "react";
import { type Color, messageOf, pb } from "./api";

const COLORS: [Color, string][] = [
  ["petrol", "Petrol"],
  ["apricot", "Apricot"],
  ["indigo", "Indigo"],
  ["mint", "Mint"],
  ["brick", "Ziegel"],
  ["plum", "Pflaume"],
];

export function Auth() {
  const [isNew, setIsNew] = useState(false);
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
          color: text("color"),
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
              <fieldset className="colors">
                <legend>Deine Farbe</legend>
                {COLORS.map(([value, label], i) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="color"
                      value={value}
                      defaultChecked={i === 0}
                      aria-label={label}
                    />
                    <span aria-hidden="true" className={`avatar ${value}`} />
                  </label>
                ))}
              </fieldset>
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
