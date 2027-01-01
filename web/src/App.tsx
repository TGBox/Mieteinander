import { useEffect, useLayoutEffect, useState } from "react";
import { localToday } from "../../shared/dates";
import { Cards } from "./Cards";
import { pb, type User } from "./api";
import { Account } from "./Account";
import { type Area, areaOf, AREAS, type PageId, PAGES } from "./areas";
import { Auth } from "./Auth";
import { Bookings } from "./Booking";
import { Board } from "./Board";
import { Bus } from "./Bus";
import { Candidates } from "./Candidates";
import { Calendar } from "./Calendar";
import { applyTheme } from "./Colors";
import { Contracts } from "./Contracts";
import { Documents } from "./Documents";
import { Events } from "./Events";
import { Flat } from "./Flat";
import { Gatherings } from "./Gatherings";
import { Guest } from "./Guest";
import { Infos } from "./Infos";
import { Keys } from "./Keys";
import { Loans } from "./Loans";
import { Mail } from "./Mail";
import { Meals } from "./Meals";
import { Money } from "./Money";
import { Nearby } from "./Nearby";
import { Notices } from "./Notices";
import { People } from "./People";
import { Plan } from "./Plan";
import { Recipes } from "./Recipes";
import { Rent } from "./Rent";
import { Rules } from "./Rules";
import { Search } from "./Search";
import { Servings } from "./Servings";
import { Shopping } from "./Shopping";
import { Stashes } from "./Stashes";
import { Stats } from "./Stats";
import { Toast } from "./Toast";
import { Today } from "./Today";
import { Avatar, Card, longDay } from "./ui";
import { useWg } from "./useWg";
import { Weather } from "./Weather";

const pageFromUrl = (): PageId =>
  PAGES.find((p) => `#${p.id}` === window.location.hash)?.id ?? "heute";

const guestToken = () => /^#gast=(\w+)$/.exec(window.location.hash)?.[1] ?? "";

const Icon = ({ path }: { path: string }) => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
    <path d={path} />
  </svg>
);

/** On phones only: the areas that do not fit into the bar */
function More() {
  return (
    <Cards>
      {AREAS.filter((a) => !a.phone).map((a) => (
        <Card key={a.label} title={a.label}>
          <Tabs area={a} />
        </Card>
      ))}
      <div className="card more">
        <a href="#konto">
          <Icon path="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 4-6 8-6s8 2 8 6" />
          Dein Konto
        </a>
      </div>
    </Cards>
  );
}

function Tabs({ area, current }: { area: Area; current?: PageId }) {
  return (
    <nav className="tabs" aria-label={`Seiten in ${area.label}`}>
      {area.pages.map((p) => (
        <a
          key={p.id}
          href={`#${p.id}`}
          aria-current={p.id === current ? "page" : undefined}
        >
          {p.label}
        </a>
      ))}
    </nav>
  );
}

function Home({ userId }: { userId: string }) {
  const { wg, error, clearError, run } = useWg();
  const [tab, setTab] = useState(pageFromUrl);

  useEffect(() => {
    const update = () => {
      setTab(pageFromUrl());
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
  const area = areaOf(tab);
  const title =
    tab === "heute"
      ? `Hallo ${me?.name ?? ""}`
      : (area ?? PAGES.find((p) => p.id === tab)!).label;

  return (
    <div className="app">
      <nav className="areas" aria-label="Bereiche">
        <p className="brand">Mieteinander</p>
        {AREAS.map((a) => (
          <a
            key={a.label}
            href={`#${a.pages[0].id}`}
            className={a.phone ? "" : "desktop"}
            aria-current={a === area ? "true" : undefined}
          >
            <Icon path={a.icon} />
            {a.label}
          </a>
        ))}
        <a
          href="#mehr"
          className="phone"
          aria-current={
            tab === "mehr" || (area && !area.phone) ? "true" : undefined
          }
        >
          <Icon path="M5 12h.5M12 12h.5M19 12h.5" />
          Mehr
        </a>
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
        {area && area.pages.length > 1 && <Tabs area={area} current={tab} />}
        {!wg && !error && <p className="muted">Lädt …</p>}
        {wg && me && tab === "heute" && <Today wg={wg} me={me} run={run} />}
        {wg && me && tab === "aufgaben" && <Plan wg={wg} me={me} run={run} />}
        {wg && me && tab === "kasse" && <Money wg={wg} me={me} run={run} />}
        {wg && tab === "infos" && <Infos wg={wg} run={run} />}
        {wg && me && tab === "einkauf" && (
          <Shopping wg={wg} me={me} run={run} />
        )}
        {wg && me && tab === "kalender" && (
          <Calendar wg={wg} me={me} run={run} />
        )}
        {wg && tab === "wohnung" && <Flat wg={wg} run={run} />}
        {wg && me && tab === "reservieren" && (
          <Bookings wg={wg} me={me} run={run} />
        )}
        {wg && me && tab === "kochen" && <Meals wg={wg} me={me} run={run} />}
        {wg && me && tab === "mitessen" && (
          <Servings wg={wg} me={me} run={run} />
        )}
        {wg && tab === "dokumente" && <Documents wg={wg} run={run} />}
        {wg && tab === "vertraege" && <Contracts wg={wg} run={run} />}
        {wg && tab === "verleih" && <Loans wg={wg} run={run} />}
        {wg && tab === "schluessel" && <Keys wg={wg} run={run} />}
        {wg && me && tab === "mitbewohnersuche" && (
          <Candidates wg={wg} me={me} run={run} />
        )}
        {wg && me && tab === "pinnwand" && <Board wg={wg} me={me} run={run} />}
        {wg && me && tab === "post" && <Mail wg={wg} me={me} run={run} />}
        {wg && me && tab === "treffen" && (
          <Gatherings wg={wg} me={me} run={run} />
        )}
        {wg && me && tab === "aktivitaeten" && (
          <Gatherings wg={wg} me={me} run={run} activities />
        )}
        {wg && me && tab === "miete" && <Rent wg={wg} me={me} run={run} />}
        {wg && me && tab === "rezepte" && <Recipes wg={wg} me={me} run={run} />}
        {wg && me && tab === "regeln" && <Rules wg={wg} me={me} run={run} />}
        {wg && tab === "orte" && <Stashes wg={wg} run={run} />}
        {wg && tab === "statistik" && <Stats wg={wg} />}
        {wg && tab === "suche" && <Search wg={wg} pages={PAGES} />}
        {wg && tab === "bus" && <Bus wg={wg} run={run} />}
        {wg && tab === "umgebung" && <Nearby wg={wg} run={run} />}
        {wg && tab === "veranstaltungen" && <Events wg={wg} run={run} />}
        {wg && tab === "wetter" && <Weather wg={wg} />}
        {wg && me && tab === "konto" && <Account wg={wg} me={me} run={run} />}
        {wg && tab === "mitteilungen" && <Notices wg={wg} run={run} />}
        {tab === "mehr" && <More />}
        {wg && me && tab === "wg" && <People wg={wg} me={me} run={run} />}
      </main>
      <Toast />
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
