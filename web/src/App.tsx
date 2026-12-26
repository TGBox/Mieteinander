import { useEffect, useState } from "react";
import { localToday } from "../../shared/dates";
import { pb } from "./api";
import { Auth } from "./Auth";
import { People } from "./People";
import { Plan } from "./Plan";
import { Today } from "./Today";
import { Avatar, longDay } from "./ui";
import { useWg } from "./useWg";

const TABS = [
  { id: "heute", label: "Heute", icon: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  {
    id: "aufgaben",
    label: "Aufgaben",
    icon: "M4 6l2 2 3-3M12 7h8M4 13l2 2 3-3M12 14h8M12 20h8M5 20h2",
  },
  {
    id: "wg",
    label: "Unsere WG",
    icon: "M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2 20c0-4 3-6 6-6s6 2 6 6M16 11a3 3 0 1 0 0-6M17 14c3 0 5 2 5 6",
  },
] as const;
type Tab = (typeof TABS)[number]["id"];

const tabFromUrl = (): Tab =>
  TABS.find((t) => `#${t.id}` === window.location.hash)?.id ?? "heute";

function Home({ userId }: { userId: string }) {
  const { wg, error, clearError, run } = useWg();
  const [tab, setTab] = useState(tabFromUrl);

  useEffect(() => {
    const update = () => {
      setTab(tabFromUrl());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  const me = wg?.users.find((u) => u.id === userId);
  const title =
    tab === "heute"
      ? `Hallo ${me?.name ?? ""}`
      : TABS.find((t) => t.id === tab)!.label;

  return (
    <div className="app">
      <nav aria-label="Bereiche">
        <p className="brand">Mieteinander</p>
        {TABS.map((t) => (
          <a
            key={t.id}
            href={`#${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
          >
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
              <path d={t.icon} />
            </svg>
            {t.label}
          </a>
        ))}
      </nav>
      <main>
        <header>
          <div>
            <small>{longDay(localToday())}</small>
            <h1>{title}</h1>
          </div>
          <div className="account">
            {tab === "wg" && (
              <button className="link" onClick={() => pb.authStore.clear()}>
                Abmelden
              </button>
            )}
            <Avatar user={me} large />
          </div>
        </header>
        {error && (
          <div role="alert" className="error banner">
            {error}
            <button className="link" onClick={clearError}>
              Schließen
            </button>
          </div>
        )}
        {!wg && !error && <p className="muted">Lädt …</p>}
        {wg && me && tab === "heute" && <Today wg={wg} me={me} run={run} />}
        {wg && me && tab === "aufgaben" && <Plan wg={wg} me={me} run={run} />}
        {wg && me && tab === "wg" && <People wg={wg} run={run} />}
      </main>
    </div>
  );
}

export function App() {
  const [userId, setUserId] = useState(
    pb.authStore.isValid ? (pb.authStore.record?.id ?? "") : "",
  );

  useEffect(() => {
    const stop = pb.authStore.onChange((_, record) =>
      setUserId(record?.id ?? ""),
    );
    if (!pb.authStore.isValid) pb.authStore.clear();
    // Extends the session. Only a real rejection signs out, not a lost connection.
    else
      pb.collection("users")
        .authRefresh()
        .catch((e) => {
          if (e.status >= 400 && e.status !== 429 && e.status < 500)
            pb.authStore.clear();
        });
    return stop;
  }, []);

  return userId ? <Home key={userId} userId={userId} /> : <Auth />;
}
