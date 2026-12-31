import { describe, expect, it } from "vitest";
import {
  asAccent,
  asHighlight,
  asNightAccent,
  asSidebar,
  contrast,
  INK,
  NIGHT,
  textOn,
  WHITE,
} from "./colors";

const SAMPLES = [
  "#000000",
  "#ffffff",
  "#ffff00",
  "#00ff00",
  "#0000ff",
  "#ff0000",
  "#808080",
  "#0b5a5e",
  "#f4a6c0",
];

describe("colors", () => {
  it("measures contrast like WCAG", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("stays readable whatever someone picks", () => {
    for (const hex of SAMPLES) {
      expect(contrast(hex, textOn(hex))).toBeGreaterThanOrEqual(4);
      expect(contrast(asAccent(hex), WHITE)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(asAccent(hex), "#e9eef0")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(asNightAccent(hex), NIGHT)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(asHighlight(hex), INK)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(asSidebar(asAccent(hex)), "#e3ebee"),
      ).toBeGreaterThanOrEqual(7);
    }
  });

  it("leaves colors alone that already work", () => {
    expect(asAccent("#0b5a5e")).toBe("#0b5a5e");
    expect(asHighlight("#ffd23f")).toBe("#ffd23f");
  });
});
