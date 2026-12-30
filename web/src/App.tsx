import { useEffect, useLayoutEffect, useState } from "react";
import { localToday } from "../../shared/dates";
import { pb, type User } from "./api";
import { Account } from "./Account";
import { Auth } from "./Auth";
import { Bookings } from "./Booking";
import { Board } from "./Board";
import { Bus } from "./Bus";
import { Calendar } from "./Calendar";
import { applyTheme } from "./Colors";
import { Contracts } from "./Contracts";
import { Documents } from "./Documents";
import { Events } from "./Events";
import { Flat } from "./Flat";
import { Gatherings } from "./Gatherings";
import { Guest } from "./Guest";
import { Infos } from "./Infos";
import { Loans } from "./Loans";
import { Mail } from "./Mail";
import { Meals } from "./Meals";
import { Money } from "./Money";
import { Nearby } from "./Nearby";
import { Notices } from "./Notices";
import { People } from "./People";
import { Plan } from "./Plan";
import { Search } from "./Search";
import { Shopping } from "./Shopping";
import { Stats } from "./Stats";
import { Today } from "./Today";
import { Avatar, longDay } from "./ui";
import { useWg } from "./useWg";
import { Weather } from "./Weather";

const TABS = [
  { id: "heute", label: "Heute", icon: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  {
    id: "aufgaben",
    label: "Aufgaben",
    icon: "M4 6l2 2 3-3M12 7h8M4 13l2 2 3-3M12 14h8M12 20h8M5 20h2",
  },
  {
    id: "einkauf",
    label: "Einkauf",
    icon: "M3 4h3l2.5 11h9.5L20 8H7M9.5 19.5v.5M17 19.5v.5",
  },
  {
    id: "kasse",
    label: "Kasse",
    icon: "M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 7l11-4v4M16 13.5h1",
  },
  {
    id: "infos",
    label: "Infos",
    icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.5v.5",
    more: true,
  },
  {
    id: "kalender",
    label: "Kalender",
    icon: "M4 6h16v14H4zM4 11h16M8 3v4M16 3v4",
    more: true,
  },
  {
    id: "post",
    label: "Post & Pakete",
    icon: "M3 6h18v12H3zM3 7l9 7 9-7",
    more: true,
  },
  {
    id: "treffen",
    label: "Großputz & Treffen",
    icon: "M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5",
    more: true,
  },
  {
    id: "pinnwand",
    label: "Pinnwand & Umfragen",
    icon: "M5 4h14v11l-5 5H5zM14 20v-5h5M9 9h6M9 13h3",
    more: true,
  },
  {
    id: "wohnung",
    label: "Schäden & Vermieter",
    icon: "M14 6a4 4 0 0 0-5 5l-6 6 3 3 6-6a4 4 0 0 0 5-5l-2.5 2.5-3-3z",
    more: true,
  },
  {
    id: "reservieren",
    label: "Waschen & Bad",
    icon: "M5 3h14v18H5zM5 8h14M12 11a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M8 5.5h.5",
    more: true,
  },
  {
    id: "kochen",
    label: "Kochplan",
    icon: "M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2 12h3M19 12h3M9 3v4M12 3v4M15 3v4",
    more: true,
  },
  {
    id: "dokumente",
    label: "Dokumente & Zähler",
    icon: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
    more: true,
  },
  {
    id: "vertraege",
    label: "Verträge",
    icon: "M5 3h14v18H5zM8 8h8M8 12h8M8 17c1.5-2 2.5-2 3.5 0s2 1 4-1",
    more: true,
  },
  {
    id: "verleih",
    label: "Verleih",
    icon: "M4 8h13l-3-3M20 16H7l3 3",
    more: true,
  },
  {
    id: "bus",
    label: "Bus",
    icon: "M5 5h14v12H5zM5 11h14M8 17v3M16 17v3M8 14h.5M15.5 14h.5",
    more: true,
  },
  {
    id: "umgebung",
    label: "In der Nähe",
    icon: "M12 21c4-5 7-8 7-12a7 7 0 0 0-14 0c0 4 3 7 7 12M12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
    more: true,
  },
  {
    id: "veranstaltungen",
    label: "Partys & Events",
    icon: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
    more: true,
  },
  {
    id: "wetter",
    label: "Wetter",
    icon: "M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.6 3.6 0 0 0 1 7",
    more: true,
  },
  {
    id: "wg",
    label: "Unsere WG",
    icon: "M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2 20c0-4 3-6 6-6s6 2 6 6M16 11a3 3 0 1 0 0-6M17 14c3 0 5 2 5 6",
    more: true,
  },
  {
    id: "statistik",
    label: "Statistik",
    icon: "M4 20h16M7 20v-7M12 20V5M17 20v-10",
    more: true,
  },
  { id: "suche", label: "Suche", icon: "", hidden: true },
  { id: "konto", label: "Dein Konto", icon: "", hidden: true },
  { id: "mitteilungen", label: "Mitteilungen", icon: "", hidden: true },
  // Only on phones, where not everything fits into the bar
  {
    id: "mehr",
    label: "Mehr",
    icon: "M5 12h.5M12 12h.5M19 12h.5",
    phone: true,
  },
] as const;
type Tab = (typeof TABS)[number]["id"];

const tabFromUrl = (): Tab =>
  TABS.find((t) => `#${t.id}` === window.location.hash)?.id ?? "heute";

const guestToken = () => /^#gast=(\w+)$/.exec(window.location.hash)?.[1] ?? "";

const Icon = ({ path }: { path: string }) => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
    <path d={path} />
  </svg>
);

function More() {
  return (
    <div className="card more">
      {TABS.filter((t) => "more" in t).map((t) => (
        <a key={t.id} href={`#${t.id}`}>
          <Icon path={t.icon} />
          {t.label}
        </a>
      ))}
      <a href="#konto">
        <Icon path="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 4-6 8-6s8 2 8 6" />
        Dein Konto
      </a>
    </div>
  );
}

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
  // Until the data is loaded, what was saved at the last sign-in is used
  const { accent, highlight } = me ?? (pb.authStore.record as User);
  useLayoutEffect(() => {
    applyTheme({ accent, highlight });
    return () => applyTheme(null);
  }, [accent, highlight]);
  const unread = wg?.notices.filter((n) => !n.read).length ?? 0;
  const isMore = TABS.some((t) => t.id === tab && "more" in t);
  const title =
    tab === "heute"
      ? `Hallo ${me?.name ?? ""}`
      : TABS.find((t) => t.id === tab)!.label;

  return (
    <div className="app">
      <nav aria-label="Bereiche">
        <p className="brand">Mieteinander</p>
        {TABS.filter((t) => !("hidden" in t)).map((t) => (
          <a
            key={t.id}
            href={`#${t.id}`}
            className={"more" in t ? "desktop" : "phone" in t ? "phone" : ""}
            aria-current={
              tab === t.id || (t.id === "mehr" && isMore) ? "page" : undefined
            }
          >
            <Icon path={t.icon} />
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
            <a className="bell" href="#suche" aria-label="Suche">
              <Icon path="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5L20 20" />
            </a>
            <a
              className="bell"
              href="#mitteilungen"
              aria-label={`Mitteilungen, ${unread} ungelesen`}
            >
              <Icon path="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />
              {unread > 0 && <span aria-hidden="true">{unread}</span>}
            </a>
            <a className="me" href="#konto" aria-label="Dein Konto">
              <Avatar user={me} size="large" />
            </a>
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
        {wg && me && tab === "kasse" && <Money wg={wg} me={me} run={run} />}
        {wg && me && tab === "infos" && <Infos wg={wg} me={me} run={run} />}
        {wg && tab === "einkauf" && <Shopping wg={wg} run={run} />}
        {wg && me && tab === "kalender" && (
          <Calendar wg={wg} me={me} run={run} />
        )}
        {wg && tab === "wohnung" && <Flat wg={wg} run={run} />}
        {wg && me && tab === "reservieren" && (
          <Bookings wg={wg} me={me} run={run} />
        )}
        {wg && me && tab === "kochen" && <Meals wg={wg} me={me} run={run} />}
        {wg && tab === "dokumente" && <Documents wg={wg} run={run} />}
        {wg && tab === "vertraege" && <Contracts wg={wg} run={run} />}
        {wg && tab === "verleih" && <Loans wg={wg} run={run} />}
        {wg && me && tab === "pinnwand" && <Board wg={wg} me={me} run={run} />}
        {wg && me && tab === "post" && <Mail wg={wg} me={me} run={run} />}
        {wg && me && tab === "treffen" && (
          <Gatherings wg={wg} me={me} run={run} />
        )}
        {wg && tab === "statistik" && <Stats wg={wg} />}
        {wg && tab === "suche" && <Search wg={wg} areas={TABS} />}
        {wg && tab === "bus" && <Bus wg={wg} run={run} />}
        {wg && tab === "umgebung" && <Nearby wg={wg} run={run} />}
        {wg && tab === "veranstaltungen" && <Events wg={wg} run={run} />}
        {wg && tab === "wetter" && <Weather wg={wg} />}
        {wg && me && tab === "konto" && <Account wg={wg} me={me} run={run} />}
        {wg && tab === "mitteilungen" && <Notices wg={wg} run={run} />}
        {tab === "mehr" && <More />}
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

  const [guest, setGuest] = useState(guestToken);
  useEffect(() => {
    const update = () => setGuest(guestToken());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  if (guest) return <Guest key={guest} token={guest} />;
  return userId ? <Home key={userId} userId={userId} /> : <Auth />;
}
