import { describe, expect, it } from "vitest";
import { arrange, fittingColumns } from "./columns";

describe("columns of cards", () => {
  it("fit the device", () => {
    // Content width of phone, tablet, laptop, desktop and two ultrawide screens
    expect([343, 736, 1132, 1612, 2252, 3132].map(fittingColumns)).toEqual([
      1, 2, 2, 4, 5, 7,
    ]);
  });

  it("leave no gaps and stay in their column when one grows", () => {
    const card = (height: number, span = 1) => ({ height, span });
    const before = arrange([card(100), card(300), card(50)], 2);
    expect(before).toEqual([
      { column: 0, top: 0 },
      { column: 1, top: 0 },
      { column: 0, top: 116 },
    ]);
    const columns = before.map((place) => place.column);
    expect(arrange([card(900), card(300), card(50)], 2, columns)[2]).toEqual({
      column: 0,
      top: 916,
    });
    // A wide one starts below both columns
    expect(arrange([card(100), card(300), card(50, 2)], 2)[2]).toEqual({
      column: 0,
      top: 316,
    });
  });
});
