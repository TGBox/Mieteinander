/** What the cook says about a meal */
export const FOOD_LABELS = [
  ["vegan", "Vegan"],
  ["vegetarian", "Vegetarisch"],
  ["lactose_free", "Laktosefrei"],
  ["gluten_free", "Glutenfrei"],
  ["meat", "Mit Fleisch"],
] as const;
export type FoodLabel = (typeof FOOD_LABELS)[number][0];

/** What a person eats or cannot eat. Anything else goes into a text of their own. */
export const DIETS = [
  ["vegan", "Vegan"],
  ["vegetarian", "Vegetarisch"],
  ["pescatarian", "Pescetarisch (Fisch, aber kein Fleisch)"],
  ["lactose", "Laktosefrei"],
  ["gluten", "Glutenfrei"],
  ["nuts", "Keine Nüsse"],
  ["pork", "Kein Schweinefleisch"],
  ["halal", "Halal"],
  ["kosher", "Koscher"],
] as const;
export type Diet = (typeof DIETS)[number][0];

/** For smoking and alcohol. Empty means the person did not say. */
export const HABITS = [
  ["", "Keine Angabe"],
  ["no", "Nein"],
  ["sometimes", "Gelegentlich"],
  ["yes", "Ja"],
] as const;
export type Habit = (typeof HABITS)[number][0];

const labelIn = (list: readonly (readonly [string, string])[], key: string) =>
  list.find(([k]) => k === key)?.[1] ?? key;
export const foodLabel = (key: string) => labelIn(FOOD_LABELS, key);
export const dietLabel = (key: string) => labelIn(DIETS, key).split(" (")[0]!;

/** Meat cannot be vegan or vegetarian */
export const contradicts = (labels: string[]) =>
  labels.includes("meat") &&
  (labels.includes("vegan") || labels.includes("vegetarian"));

/** Vegan food is always vegetarian and without lactose, so that is not repeated. */
export const shownLabels = (labels: string[]) =>
  FOOD_LABELS.map(([key]) => key).filter(
    (key) =>
      labels.includes(key) &&
      !(
        labels.includes("vegan") &&
        (key === "vegetarian" || key === "lactose_free")
      ),
  );

/** "no" if it does not fit, "ask" if the labels do not tell */
function fits(diet: string, labels: string[]): "yes" | "no" | "ask" {
  const has = (label: FoodLabel) => labels.includes(label);
  const sure = (yes: boolean) => (yes ? "yes" : "ask");
  const plants = has("vegan") || has("vegetarian");
  switch (diet) {
    case "vegan":
      return has("meat") ? "no" : sure(has("vegan"));
    case "vegetarian":
    case "pescatarian":
      return has("meat") ? "no" : sure(plants);
    case "lactose":
      return sure(has("vegan") || has("lactose_free"));
    case "gluten":
      return sure(has("gluten_free"));
    case "pork":
      return sure(plants);
    default:
      return "ask";
  }
}

/** What someone with these diets should know before eating. Empty if everything fits. */
export function foodWarning(diets: string[], labels: string[]): string {
  const names = (answer: "no" | "ask") =>
    diets
      .filter((diet) => fits(diet, labels) === answer)
      .map(dietLabel)
      .join(", ");
  const no = names("no");
  const ask = names("ask");
  return [
    no && `Passt nicht zu deinen Angaben: ${no}.`,
    ask && `Frag lieber nach, das steht nicht dabei: ${ask}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
