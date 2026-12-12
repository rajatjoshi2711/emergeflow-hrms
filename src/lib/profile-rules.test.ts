import { describe, expect, it } from "vitest";
import { isResumeStale, resumeDueDate } from "./profile-rules";

describe("resume refresh", () => {
  it("is stale with no resume", () => {
    expect(isResumeStale(null)).toBe(true);
  });
  it("is due three calendar months after upload", () => {
    expect(resumeDueDate(new Date("2026-09-12T10:00:00Z")).toISOString().slice(0, 10)).toBe("2026-12-12");
  });
  it("clamps to the end of a shorter month", () => {
    expect(resumeDueDate(new Date("2026-11-30T00:00:00Z")).toISOString().slice(0, 10)).toBe("2027-02-28");
  });
  it("is fresh before the due date and stale on it", () => {
    const uploaded = new Date("2026-09-12T10:00:00Z");
    expect(isResumeStale(uploaded, new Date("2026-12-12T09:00:00Z"))).toBe(false);
    expect(isResumeStale(uploaded, new Date("2026-12-12T10:00:00Z"))).toBe(true);
  });
});
