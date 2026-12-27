import { describe, expect, it } from "bun:test";
import { currentMoveClears, filterRows, labelMatches, queryApplies, railFilterShows, rewindBoxes } from "../src/areas/studio/panels/stepsRailFilter.js";

describe("The rail filter's rules", () => {
  it("shows the input above five steps only", () => {
    expect(railFilterShows(5)).toBe(false);
    expect(railFilterShows(6)).toBe(true);
  });

  it("applies a query only while the input shows and the query holds text", () => {
    expect(queryApplies(6, "a")).toBe(true);
    expect(queryApplies(5, "a")).toBe(false);
    expect(queryApplies(6, "   ")).toBe(false);
  });

  it("matches the printed label, ignoring case and outer spaces", () => {
    expect(labelMatches("Credit Check", "  credit ")).toBe(true);
    expect(labelMatches("Credit Check", "review")).toBe(false);
  });

  it("keeps each match's index in the whole draft", () => {
    const rows = ["a", "Review", "b", "review 2", "c", "d"];

    expect(filterRows(rows, (r) => r, "review").map((r) => r.index)).toEqual([1, 3]);
  });

  it("keeps every row at five steps with a held query", () => {
    expect(filterRows(["a", "b", "c", "d", "e"], (r) => r, "zzz")).toHaveLength(5);
  });

  it("clears for a current step the query hides, and not for a match or an absent step", () => {
    expect(currentMoveClears(7, "review", "Approve")).toBe(true);
    expect(currentMoveClears(7, "review", "Review it")).toBe(false);
    expect(currentMoveClears(7, "review", undefined)).toBe(false);
    expect(currentMoveClears(7, "", "Approve")).toBe(false);
    expect(currentMoveClears(5, "review", "Approve")).toBe(false);
  });

  it("puts every scrolling box back at its top, skipping an unmounted one", () => {
    const rows = { scrollTop: 198 };
    const rail = { scrollTop: 40 };

    rewindBoxes([rows, null, rail]);

    expect([rows.scrollTop, rail.scrollTop]).toEqual([0, 0]);
  });
});
