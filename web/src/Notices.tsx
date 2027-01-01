import { pb } from "./api";
import { Card, when } from "./ui";
import type { Run, Wg } from "./useWg";

export function Notices({ wg, run }: { wg: Wg; run: Run }) {
  const unread = wg.notices.filter((n) => !n.read);
  const markRead = (ids: string[]) =>
    run(async () => {
      const batch = pb.createBatch();
      for (const id of ids)
        batch.collection("notices").update(id, { read: true });
      await batch.send();
    });
  return (
    <Card title="Für dich">
      {wg.notices.length === 0 && (
        <p className="muted">
          Noch nichts. Was hier landet, stellst du in{" "}
          <a href="#konto">deinem Konto</a> ein.
        </p>
      )}
      {unread.length > 0 && (
        <button
          className="secondary"
          onClick={() => markRead(unread.map((n) => n.id))}
        >
          Alle als gelesen markieren
        </button>
      )}
      <div className="entries">
        {wg.notices.map((n) => (
          <a
            className={`notice ${n.read ? "" : "unread"}`}
            key={n.id}
            href={`#${n.link || "heute"}`}
            onClick={() => {
              if (!n.read) void markRead([n.id]);
            }}
          >
            <span className="grow">
              <b>
                {n.title}
                {!n.read && <span className="hidden"> (ungelesen)</span>}
              </b>
              <small>{n.body}</small>
            </span>
            <small>{when(n.created)}</small>
          </a>
        ))}
      </div>
    </Card>
  );
}
