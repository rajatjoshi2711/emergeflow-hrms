import { describe, expect, it } from "vitest";
import { midMonthSettlement, monthEndSettlement, nextSettlementDate } from "./reimbursement-rules";

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const none = new Set<string>();

describe("settlement dates", () => {
  it("keeps a 15th that is a working day", () => {
    // 15 December 2026 is a Tuesday.
    expect(iso(midMonthSettlement(2026, 11, none))).toBe("2026-12-15");
  });

  it("moves a weekend 15th forward to Monday", () => {
    // 15 November 2026 is a Sunday.
    expect(iso(midMonthSettlement(2026, 10, none))).toBe("2026-11-16");
  });

  it("moves a 15th holiday forward past the holiday and the weekend", () => {
    // 15 January 2027 is a Friday; a holiday then pushes it to Monday the 18th.
    expect(iso(midMonthSettlement(2027, 0, new Set(["2027-01-15"])))).toBe("2027-01-18");
  });

  it("moves a weekend month end back to Friday", () => {
    // 31 October 2026 is a Saturday.
    expect(iso(monthEndSettlement(2026, 9, none))).toBe("2026-10-30");
  });

  it("moves a holiday month end back to the last working day", () => {
    // 31 December 2026 is a Thursday.
    expect(iso(monthEndSettlement(2026, 11, new Set(["2026-12-31"])))).toBe("2026-12-30");
  });

  it("handles February", () => {
    // 28 February 2027 is a Sunday.
    expect(iso(monthEndSettlement(2027, 1, none))).toBe("2027-02-26");
  });
});

describe("nextSettlementDate", () => {
  it("picks the 15th for a claim on the 2nd", () => {
    expect(iso(nextSettlementDate(d("2026-12-02"), none))).toBe("2026-12-15");
  });

  it("picks the 15th for a claim on the 15th itself", () => {
    expect(iso(nextSettlementDate(d("2026-12-15"), none))).toBe("2026-12-15");
  });

  it("picks the month end for a claim after the 15th", () => {
    expect(iso(nextSettlementDate(d("2026-12-16"), none))).toBe("2026-12-31");
  });

  it("rolls into next month once the month end has passed", () => {
    // 31 October 2026 settles on Friday the 30th, so a claim on the 31st goes to 16 November.
    expect(iso(nextSettlementDate(d("2026-10-31"), none))).toBe("2026-11-16");
  });
});
