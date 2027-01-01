import { type ReactNode, useLayoutEffect, useRef } from "react";
import { arrange, fittingColumns, GAP } from "../../shared/columns";

/** Height of a grid row. Firefox stops at 10,000 rows, so single pixels would not be enough. */
const ROW = 4;

/** Cards in as many columns as fit, packed without gaps. */
export function Cards({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const grid = box.current!;
    let shown: HTMLElement[] = [];
    let count = 0;
    let kept: number[] = [];

    function layout() {
      const cards = ([...grid.children] as HTMLElement[]).filter(
        (card) => card.offsetHeight > 0,
      );
      const fitting = fittingColumns(grid.clientWidth);
      const spanOf = (card: HTMLElement) =>
        Math.min(card.classList.contains("wide") ? 2 : 1, fitting);
      // Few cards share the whole width
      const columns = Math.min(
        fitting,
        Math.max(
          1,
          cards.reduce((sum, card) => sum + spanOf(card), 0),
        ),
      );
      const same =
        columns === count &&
        cards.length === shown.length &&
        cards.every((card, i) => card === shown[i]);
      if (!same) {
        // The width decides about the height, so it comes first
        grid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
        grid.style.gridAutoRows = `${ROW}px`;
        grid.style.rowGap = "0";
        for (const card of cards)
          card.style.gridArea = `auto / auto / auto / span ${spanOf(card)}`;
      }
      const rows = (pixels: number) => Math.ceil(pixels / ROW);
      const sizes = cards.map((card) => ({
        height: rows(card.offsetHeight + GAP) * ROW - GAP,
        span: spanOf(card),
      }));
      const places = arrange(sizes, columns, same ? kept : undefined);
      places.forEach(({ column, top }, i) => {
        const { height, span } = sizes[i]!;
        cards[i]!.style.gridArea =
          `${top / ROW + 1} / ${column + 1} / span ${rows(height + GAP)} / span ${span}`;
      });
      shown = cards;
      count = columns;
      kept = places.map((place) => place.column);
    }

    const sizes = new ResizeObserver(layout);
    const watch = () => {
      sizes.disconnect();
      for (const card of grid.children) sizes.observe(card);
    };
    const list = new MutationObserver(() => {
      watch();
      layout();
    });
    list.observe(grid, { childList: true });
    watch();
    layout();
    return () => {
      list.disconnect();
      sizes.disconnect();
    };
  }, []);

  return (
    <div className="cards" ref={box}>
      {children}
    </div>
  );
}
