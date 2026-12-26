/** Text with one entry per line, without empty lines and duplicates */
export const linesOf = (text: string): string[] => [
  ...new Set(
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  ),
];

/** "2,0,2" becomes [0, 2] */
export const choicesOf = (text: string): number[] =>
  [...new Set(text.split(",").filter(Boolean).map(Number))].sort(
    (a, b) => a - b,
  );
