import { useEffect, useState } from "react";
import { localToday, mondayOf } from "../../shared/dates";
import { usage } from "../../shared/meters";
import { formatEuro } from "../../shared/money";
import { lastMonths, streak, sumBy } from "../../shared/stats";
import { Cards } from "./Cards";
import { type ChoreRun, messageOf, pb, type Purchase } from "./api";
import { CATEGORIES } from "./Money";
import { Avatar, Card, monthName, shortDay } from "./ui";
import type { Wg } from "./useWg";

const MONTHS = 12;
const HEIGHT = 140;
const AUTO = "auto";

type History = { purchases: Purchase[]; runs: ChoreRun[] };

/** More than the rest of the app needs, so it is only loaded here. */
function useHistory(since: string, version: unknown) {
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      pb.collection("purchases").getFullList<Purchase>({
        filter: pb.filter("bought_on >= {:since} && status != 'declined'", {
          since,
        }),
      }),
      pb.collection("chore_runs").getFullList<ChoreRun>({
        filter: pb.filter("week >= {:since}", { since }),
      }),
    ]).then(
      ([purchases, runs]) => {
        if (!active) return;
        setHistory({ purchases, runs });
        setError("");
      },
      (e) => active && setError(messageOf(e)),
    );
    return () => {
      active = false;
    };
  }, [since, version]);
  return { history, error };
}

const short = (month: string) => monthName(`${month}-01`).slice(0, 3);

/** One column per month. Values are in the tooltip and in the table below. */
function MonthColumns({ rows }: { rows: { month: string; sum: number }[] }) {
  const [active, setActive] = useState(rows.length - 1);
  const top = Math.max(...rows.map((r) => r.sum), 1);
  const shown = rows[active]!;
  return (
    <>
      <p aria-live="polite">
        <b className="big">{formatEuro(shown.sum)}</b>{" "}
        <small>im {monthName(`${shown.month}-01`)}</small>
      </p>
      <div className="columns" style={{ height: HEIGHT }}>
        {rows.map((r, i) => (
          <button
            key={r.month}
            aria-label={`${monthName(`${r.month}-01`)}: ${formatEuro(r.sum)}`}
            aria-pressed={i === active}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
          >
            <span style={{ height: `${(r.sum / top) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="columns-axis" aria-hidden="true">
        {rows.map((r) => (
          <small key={r.month}>{short(r.month)}</small>
        ))}
      </div>
      <details>
        <summary>Als Tabelle</summary>
        <table>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <th scope="row">{monthName(`${r.month}-01`)}</th>
                <td>{formatEuro(r.sum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** Horizontal bars with their value written next to them */
function Bars({
  rows,
}: {
  rows: { label: string; value: number; text: string }[];
}) {
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <>
      {rows.map((r) => (
        <div key={r.label}>
          <span className="split">
            <span>{r.label}</span>
            <span className="money">{r.text}</span>
          </span>
          <span className="bar" aria-hidden="true">
            <span style={{ width: `${(r.value / top) * 100}%` }} />
          </span>
        </div>
      ))}
    </>
  );
}

function Spending({ purchases, wg }: { purchases: Purchase[]; wg: Wg }) {
  const months = lastMonths(localToday(), MONTHS);
  const [range, setRange] = useState(3);
  const perMonth = sumBy(
    purchases,
    (p) => p.bought_on.slice(0, 7),
    (p) => p.amount,
  );
  const recent = purchases.filter(
    (p) => p.bought_on.slice(0, 7) >= months[MONTHS - range]!,
  );
  const total = recent.reduce((sum, p) => sum + p.amount, 0);
  const share = (sum: number) =>
    `${formatEuro(sum)}, ${Math.round((sum / total) * 100)} %`;
  const labelOf = (key: string) =>
    CATEGORIES.find(([id]) => id === key)?.[1] ?? "Ohne Kategorie";

  if (purchases.length === 0)
    return (
      <Card title="Ausgaben" wide>
        <p className="muted">
          Sobald in der <a href="#kasse">WG-Kasse</a> Käufe stehen, seht ihr
          hier, wohin das Geld geht.
        </p>
      </Card>
    );
  return (
    <>
      <Card title="Ausgaben pro Monat" wide>
        <MonthColumns
          rows={months.map((month) => ({
            month,
            sum: perMonth.find((m) => m.key === month)?.sum ?? 0,
          }))}
        />
      </Card>
      <Card title="Wohin das Geld geht">
        <label>
          Zeitraum
          <select
            value={range}
            onChange={(e) => setRange(Number(e.target.value))}
          >
            <option value={1}>Dieser Monat</option>
            <option value={3}>Letzte 3 Monate</option>
            <option value={12}>Letzte 12 Monate</option>
          </select>
        </label>
        {recent.length === 0 && (
          <p className="muted">In diesem Zeitraum gab es keine Ausgaben.</p>
        )}
        <Bars
          rows={sumBy(
            recent,
            (p) => p.category,
            (p) => p.amount,
          ).map(({ key, sum }) => ({
            label: labelOf(key),
            value: sum,
            text: share(sum),
          }))}
        />
        {recent.length > 0 && (
          <>
            <h3>Wer eingekauft hat</h3>
            <Bars
              rows={sumBy(
                recent,
                (p) => (p.status === "auto" ? AUTO : p.buyer),
                (p) => p.amount,
              ).map(({ key, sum }) => ({
                label:
                  key === AUTO
                    ? "Regelmäßig vom WG-Konto"
                    : (wg.users.find((u) => u.id === key)?.name ??
                      "Ausgezogen"),
                value: sum,
                text: formatEuro(sum),
              }))}
            />
          </>
        )}
      </Card>
    </>
  );
}

function Cleaning({ runs, wg }: { runs: ChoreRun[]; wg: Wg }) {
  const week = mondayOf(localToday());
  const past = runs.filter((r) => r.week <= week);
  const done = past.filter((r) => r.done);
  return (
    <Card title="Putzen">
      {wg.users.map((u) => {
        const duties = past.filter((r) => r.assignee === u.id);
        const finished = duties.filter((r) => r.done).length;
        const inRow = streak(runs, u.id, week);
        const helped = done.filter(
          (r) => r.done_by === u.id && r.assignee !== u.id,
        ).length;
        return (
          <div className="row" key={u.id}>
            <Avatar user={u} />
            <div className="grow">
              <b>{u.name}</b>
              <small>
                {finished} von {duties.length} Diensten geputzt
                {helped > 0 && `, ${helped}-mal für andere`}
              </small>
            </div>
            {inRow > 1 && (
              <span className="chip good">{inRow} Wochen in Folge</span>
            )}
          </div>
        );
      })}
      <h3>Geputzte Räume</h3>
      <Bars
        rows={wg.chores.map((c) => {
          const count = done.filter((r) => r.chore === c.id).length;
          return { label: c.title, value: count, text: `${count}-mal` };
        })}
      />
      <p className="muted">Aus den letzten 12 Monaten.</p>
    </Card>
  );
}

const number = (value: number) =>
  value.toLocaleString("de-DE", { maximumFractionDigits: 2 });

function Consumption({ wg }: { wg: Wg }) {
  const meters = wg.meters.map((m) => ({
    meter: m,
    periods: usage(wg.readings.filter((r) => r.meter === m.id)).slice(0, 6),
  }));
  const known = meters.filter((m) => m.periods.length > 0);
  if (known.length === 0) return null;
  return (
    <Card title="Verbrauch pro Tag">
      {known.map(({ meter, periods }) => (
        <div className="grow gap" key={meter.id}>
          <h3>{meter.title}</h3>
          <Bars
            rows={periods.map((p) => ({
              label: `${shortDay(p.from)} bis ${shortDay(p.until)}`,
              value: p.perDay,
              text: `${number(p.perDay)} ${meter.unit}`,
            }))}
          />
        </div>
      ))}
    </Card>
  );
}

export function Stats({ wg }: { wg: Wg }) {
  const since = `${lastMonths(localToday(), MONTHS)[0]}-01`;
  // The loaded purchases and duties change whenever someone enters something
  const version = `${wg.purchases.map((p) => `${p.id}${p.status}${p.amount}${p.category}`).join()}${wg.runs.map((r) => Number(r.done)).join("")}`;
  const { history, error } = useHistory(since, version);
  return (
    <Cards>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!history && !error && <p className="muted">Lädt …</p>}
      {history && <Spending purchases={history.purchases} wg={wg} />}
      {history && <Cleaning runs={history.runs} wg={wg} />}
      <Consumption wg={wg} />
    </Cards>
  );
}
