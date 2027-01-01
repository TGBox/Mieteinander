/** Space between cards in pixels */
export const GAP = 16;

/** How many columns fit next to each other. Large screens get wider columns. */
export function fittingColumns(width: number): number {
  const narrowest = width < 760 ? 330 : 380;
  return Math.max(1, Math.floor((width + GAP) / (narrowest + GAP)));
}

export type Place = { column: number; top: number };

/**
 * Puts each card below the shortest column, so that no gaps remain next to tall ones.
 * "keep" are the columns from before: a card that only grows must not make others jump sideways.
 */
export function arrange(
  cards: { height: number; span: number }[],
  columns: number,
  keep?: number[],
): Place[] {
  const ends = Array<number>(columns).fill(0);
  const topAt = (column: number, span: number) =>
    Math.max(...ends.slice(column, column + span));
  return cards.map(({ height, span }, index) => {
    let column = keep?.[index] ?? 0;
    if (!keep)
      for (let next = 1; next + span <= columns; next++)
        if (topAt(next, span) < topAt(column, span)) column = next;
    const top = topAt(column, span);
    ends.fill(top + height + GAP, column, column + span);
    return { column, top };
  });
}
