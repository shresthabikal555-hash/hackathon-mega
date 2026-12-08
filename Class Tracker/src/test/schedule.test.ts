import { describe, expect, it } from "vitest";

import { getNextClass } from "@/lib/schedule";

// 7 Dec 2026 is a Monday (day 1).
const at = (day: number, h: number, m: number) => new Date(2026, 11, 6 + day, h, m);

const classes = [
  { id: "a", day_of_week: 1, start_time: "09:00:00", end_time: "10:30:00" },
  { id: "b", day_of_week: 1, start_time: "11:00:00", end_time: "12:30:00" },
  { id: "c", day_of_week: 3, start_time: "14:00:00", end_time: "16:00:00" },
];

describe("getNextClass", () => {
  it("returns the class that is happening right now", () => {
    expect(getNextClass(classes, at(1, 10, 0))).toEqual({ item: classes[0], inProgress: true });
  });

  it("returns the next class later the same day", () => {
    expect(getNextClass(classes, at(1, 10, 45))).toEqual({ item: classes[1], inProgress: false });
  });

  it("moves on to a later day once today's classes are over", () => {
    expect(getNextClass(classes, at(1, 13, 0))?.item.id).toBe("c");
  });

  it("wraps around to next week after the last class", () => {
    expect(getNextClass(classes, at(4, 9, 0))?.item.id).toBe("a");
  });

  it("returns nothing when there are no classes", () => {
    expect(getNextClass([], at(1, 9, 0))).toBeNull();
  });
});
