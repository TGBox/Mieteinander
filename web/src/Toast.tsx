import { useEffect, useState } from "react";

const EVENT = "wg-toast";
const SECONDS = 4;
export const SAVED = "Gespeichert";

/** Confirms at the edge of the screen that something worked */
export const announce = (text: string) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: text }));

export function Toast() {
  const [shown, setShown] = useState({ text: "", count: 0 });
  useEffect(() => {
    const show = (event: Event) =>
      setShown(({ count }) => ({
        text: String((event as CustomEvent<string>).detail),
        count: count + 1,
      }));
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  useEffect(() => {
    if (!shown.text) return;
    const timer = window.setTimeout(
      () => setShown(({ count }) => ({ text: "", count })),
      SECONDS * 1000,
    );
    return () => window.clearTimeout(timer);
  }, [shown]);
  // The container stays, otherwise screen readers miss the first message
  return (
    <div className="toast" role="status">
      {shown.text && (
        <p key={shown.count}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
            <path d="M3 8.5l3.2 3.2L13 5" />
          </svg>
          {shown.text}
        </p>
      )}
    </div>
  );
}
