/** Makes "Müll", "muell" and "MÜLL" the same */
export const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");

/** Entries that contain every word. Hits in the title come first. */
export function search<T extends { title: string; text: string }>(
  query: string,
  entries: T[],
): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const has = (text: string) => {
    const known = plain(text);
    return words.every((word) => known.includes(word));
  };
  return [
    ...entries.filter((e) => has(e.title)),
    ...entries.filter((e) => !has(e.title) && has(`${e.title} ${e.text}`)),
  ];
}
