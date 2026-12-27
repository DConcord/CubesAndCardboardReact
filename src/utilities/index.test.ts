import { describe, expect, it } from "vitest";
import {
  formatIsoDate,
  humanTime_ms,
  insertKeyAfter,
  insertKeyAfterMulti,
  insertKeyAtPos,
  insertKeyBefore,
} from ".";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("humanTime_ms", () => {
  it.each([
    [500, "500ms"],
    [SECOND + 5, "1s, 5ms"],
    [2 * MINUTE + 3 * SECOND, "2m, 3s"],
    [3 * HOUR + 15 * MINUTE, "3h, 15m"],
    [2 * DAY + 4 * HOUR, "2d, 4h"],
    [7 * DAY, "7d"],
    [-3 * HOUR, "3h, 0m ago"],
  ])("formats %i ms as %s", (ms, expected) => {
    expect(humanTime_ms(ms)).toBe(expected);
  });
});

describe("formatIsoDate", () => {
  it("uses Denver time, even when the UTC date is the next day", () => {
    expect(formatIsoDate("2026-06-21T02:00:00Z")).toBe("Sat, Jun 20, 2026");
  });
});

describe("insertKey helpers", () => {
  const obj = { a: 1, c: 3 };
  it("control key order", () => {
    expect(Object.keys(insertKeyAtPos("b", 2, obj, 1))).toEqual(["a", "b", "c"]);
    expect(Object.keys(insertKeyAfter("b", 2, obj, "a"))).toEqual(["a", "b", "c"]);
    expect(Object.keys(insertKeyBefore("b", 2, obj, "c"))).toEqual(["a", "b", "c"]);
    const insert = [
      { key: "b", value: 2, afterKey: "a" },
      { key: "d", value: 4, afterKey: "c" },
    ];
    expect(Object.entries(insertKeyAfterMulti({ obj, insert }))).toEqual([["a", 1], ["b", 2], ["c", 3], ["d", 4]]);
  });
});
