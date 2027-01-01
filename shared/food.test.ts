import { describe, expect, it } from "vitest";
import { contradicts, foodWarning, shownLabels } from "./food";

describe("food for everyone", () => {
  it("does not repeat what vegan already says", () => {
    expect(shownLabels(["lactose_free", "vegetarian", "vegan"])).toEqual([
      "vegan",
    ]);
    expect(shownLabels(["lactose_free", "meat"])).toEqual([
      "lactose_free",
      "meat",
    ]);
    expect(contradicts(["meat", "vegetarian"])).toBe(true);
    expect(contradicts(["meat", "lactose_free"])).toBe(false);
  });

  it("only calls food suitable if the labels say so", () => {
    expect(foodWarning([], ["meat"])).toBe("");
    expect(foodWarning(["vegan", "lactose"], ["vegan"])).toBe("");
    expect(foodWarning(["pescatarian", "pork"], ["vegetarian"])).toBe("");
    expect(foodWarning(["vegan"], ["meat"])).toContain("Passt nicht");
    // Vegetarian food can still contain milk
    expect(foodWarning(["vegan", "lactose"], ["vegetarian"])).toBe(
      "Frag lieber nach, das steht nicht dabei: Vegan, Laktosefrei.",
    );
    expect(foodWarning(["nuts"], ["vegan"])).toContain("Keine Nüsse");
    expect(foodWarning(["gluten"], [])).toContain("Glutenfrei");
  });
});
