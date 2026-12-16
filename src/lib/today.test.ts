import { describe, expect, it } from "vitest";
import { currentYearInIndia, todayInIndia } from "./today";

describe("todayInIndia", () => {
  it("is already the next day after 18:30 UTC", () => {
    expect(todayInIndia(new Date("2026-02-28T19:00:00Z")).toISOString()).toBe("2026-03-01T00:00:00.000Z");
  });
  it("matches the UTC day earlier in the day", () => {
    expect(todayInIndia(new Date("2026-03-01T10:00:00Z")).toISOString()).toBe("2026-03-01T00:00:00.000Z");
  });
  it("turns the year at midnight India time", () => {
    expect(currentYearInIndia(new Date("2026-12-31T18:45:00Z"))).toBe(2027);
  });
});
