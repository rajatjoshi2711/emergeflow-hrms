import { describe, expect, it } from "vitest";
import { candidateStatus, formatInterviewTime, parseIndiaDateTime } from "./interviews";

describe("interview times", () => {
  it("reads a typed time as India time", () => {
    expect(parseIndiaDateTime("2027-01-15T14:30")?.toISOString()).toBe("2027-01-15T09:00:00.000Z");
    expect(parseIndiaDateTime("2027-01-15")).toBeNull();
    expect(parseIndiaDateTime("2027-13-01T10:00")).toBeNull();
  });
  it("shows the time back in India time", () => {
    expect(formatInterviewTime(new Date("2027-01-15T09:00:00Z"))).toMatch(/15 January 2027, 2:30 pm IST/i);
  });
});

describe("candidate status", () => {
  const at = new Date("2027-01-15T09:00:00Z");
  it("waits on the earliest open round", () => {
    expect(candidateStatus([{ round: 2, submittedAt: null, result: null, scheduledAt: at }]).label).toBe(
      "Round 2 awaiting feedback"
    );
  });
  it("shows the latest result when every round has feedback", () => {
    expect(
      candidateStatus([
        { round: 1, submittedAt: new Date("2027-01-15"), result: "select", scheduledAt: at },
        { round: 2, submittedAt: new Date("2027-01-20"), result: "reject", scheduledAt: at },
      ])
    ).toEqual({ label: "Round 2: Reject", tone: "danger" });
  });
});
