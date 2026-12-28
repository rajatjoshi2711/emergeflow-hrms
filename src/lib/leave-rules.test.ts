import { describe, expect, it } from "vitest";
import {
  floatingHolidayAllowance,
  carriedForwardAmount,
  longAbsenceNoticeDate,
  longestRunAway,
  menstrualWindow,
  parseCalendarDate,
  hasFloatingNotice,
  earliestLeaveDate,
  clashingLeaveDays,
  workingLeaveDates,
  FULL_TIME_QUARTERLY_LEAVE_PER_TYPE,
  INTERN_MONTHLY_LEAVE_PER_TYPE,
  MONTHLY_MENSTRUAL_WFH_CREDIT,
  MONTHLY_WFH_CREDIT,
  accrualPeriodStarts,
  creditForPeriod,
  isMonthStart,
  isQuarterStart,
  menstrualAccrualPeriodStarts,
  nextPeriodStart,
  periodStartFor,
  monthBounds,
  roundToHalf,
  toUtcDateOnly,
} from "./leave-rules";

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const ymd = (date: Date) => date.toISOString().slice(0, 10);

describe("entitlement constants match the design doc", () => {
  it("gives full-time employees 8 of each leave type per year", () => {
    expect(FULL_TIME_QUARTERLY_LEAVE_PER_TYPE * 4).toBe(8);
  });

  it("gives interns 12 of each leave type per year", () => {
    expect(INTERN_MONTHLY_LEAVE_PER_TYPE * 12).toBe(12);
  });

  it("gives everyone 2 WFH days a month", () => {
    expect(MONTHLY_WFH_CREDIT).toBe(2);
  });
});

describe("isMonthStart / isQuarterStart", () => {
  it("detects the 1st of a month", () => {
    expect(isMonthStart(utc("2026-03-01"))).toBe(true);
    expect(isMonthStart(utc("2026-03-02"))).toBe(false);
  });

  it("detects Jan/Apr/Jul/Oct 1st only", () => {
    for (const iso of ["2026-01-01", "2026-04-01", "2026-07-01", "2026-10-01"]) {
      expect(isQuarterStart(utc(iso))).toBe(true);
    }
    for (const iso of ["2026-02-01", "2026-12-01", "2026-04-15"]) {
      expect(isQuarterStart(utc(iso))).toBe(false);
    }
  });
});

describe("periodStartFor", () => {
  it("snaps to the containing month", () => {
    expect(ymd(periodStartFor(utc("2026-06-16"), "monthly"))).toBe("2026-06-01");
    expect(ymd(periodStartFor(utc("2026-06-01"), "monthly"))).toBe("2026-06-01");
  });

  it("snaps to the containing quarter", () => {
    expect(ymd(periodStartFor(utc("2026-02-15"), "quarterly"))).toBe("2026-01-01");
    expect(ymd(periodStartFor(utc("2026-05-20"), "quarterly"))).toBe("2026-04-01");
    expect(ymd(periodStartFor(utc("2026-12-31"), "quarterly"))).toBe("2026-10-01");
  });
});

describe("nextPeriodStart", () => {
  it("advances a month, crossing the year boundary", () => {
    expect(ymd(nextPeriodStart(utc("2026-12-01"), "monthly"))).toBe("2027-01-01");
  });

  it("advances a quarter, crossing the year boundary", () => {
    expect(ymd(nextPeriodStart(utc("2026-10-01"), "quarterly"))).toBe("2027-01-01");
  });
});

describe("roundToHalf", () => {
  it("snaps to the nearest half day", () => {
    expect(roundToHalf(1.2)).toBe(1);
    expect(roundToHalf(1.3)).toBe(1.5);
    expect(roundToHalf(1.74)).toBe(1.5);
    expect(roundToHalf(1.8)).toBe(2);
  });
});

describe("toUtcDateOnly", () => {
  it("strips the time component", () => {
    expect(toUtcDateOnly(new Date("2026-05-20T17:45:31.000Z")).toISOString()).toBe(
      "2026-05-20T00:00:00.000Z"
    );
  });
});

describe("creditForPeriod", () => {
  it("gives the full quarterly amount to someone employed when the quarter opens", () => {
    // Regression: this used to prorate against the quarter that had just ended,
    // handing a Feb joiner 1 day on 1 Apr despite working all of Q2.
    expect(creditForPeriod(2, utc("2026-04-01"), "quarterly", utc("2026-02-15"))).toBe(2);
  });

  it("gives the full monthly amount to someone employed when the month opens", () => {
    expect(creditForPeriod(1, utc("2026-07-01"), "monthly", utc("2026-06-16"))).toBe(1);
  });

  it("gives the full amount when joining exactly on the period start", () => {
    expect(creditForPeriod(2, utc("2026-04-01"), "quarterly", utc("2026-04-01"))).toBe(2);
  });

  it("prorates the quarter the employee joins partway through", () => {
    // Joined 15 Feb, Q1 runs Jan-Mar: 44 of 90 days left -> 2 * 0.489 = 0.978 -> 1
    expect(creditForPeriod(2, utc("2026-01-01"), "quarterly", utc("2026-02-15"))).toBe(1);
  });

  it("prorates the month the employee joins partway through", () => {
    // Joined 16 Jun, June has 30 days, 15 remain -> 1 * 0.5 = 0.5
    expect(creditForPeriod(1, utc("2026-06-01"), "monthly", utc("2026-06-16"))).toBe(0.5);
  });

  it("credits nothing for a period that ended before the employee joined", () => {
    expect(creditForPeriod(2, utc("2026-01-01"), "quarterly", utc("2026-04-01"))).toBe(0);
    expect(creditForPeriod(2, utc("2026-01-01"), "quarterly", utc("2026-08-01"))).toBe(0);
  });

  it("only ever returns whole or half days", () => {
    for (const joinDay of [2, 7, 13, 19, 23, 28]) {
      const amount = creditForPeriod(2, utc("2026-04-01"), "quarterly", utc(`2026-05-${String(joinDay).padStart(2, "0")}`));
      expect(amount % 0.5).toBe(0);
    }
  });
});

describe("accrualPeriodStarts", () => {
  it("lists each quarter from the join quarter to the current one", () => {
    const periods = accrualPeriodStarts(utc("2026-02-15"), utc("2026-07-01"), "quarterly");
    expect(periods.map(ymd)).toEqual(["2026-01-01", "2026-04-01", "2026-07-01"]);
  });

  it("lists each month from the join month to the current one", () => {
    const periods = accrualPeriodStarts(utc("2026-06-16"), utc("2026-08-01"), "monthly");
    expect(periods.map(ymd)).toEqual(["2026-06-01", "2026-07-01", "2026-08-01"]);
  });

  it("does not reach back past the current year, since balances lapse annually", () => {
    const periods = accrualPeriodStarts(utc("2023-05-10"), utc("2026-04-01"), "quarterly");
    expect(periods.map(ymd)).toEqual(["2026-01-01", "2026-04-01"]);
  });

  it("returns the single current period when run on the join date", () => {
    const periods = accrualPeriodStarts(utc("2026-04-01"), utc("2026-04-01"), "quarterly");
    expect(periods.map(ymd)).toEqual(["2026-04-01"]);
  });

  it("catches up every missed month when a run is skipped", () => {
    const periods = accrualPeriodStarts(utc("2026-01-01"), utc("2026-05-01"), "monthly");
    expect(periods).toHaveLength(5);
  });
});

describe("a full-time employee joining mid-quarter, across the year", () => {
  it("gets the partial join quarter plus full credit for every later quarter", () => {
    const joinDate = utc("2026-02-15");
    const periods = accrualPeriodStarts(joinDate, utc("2026-10-01"), "quarterly");
    const amounts = periods.map((p) => creditForPeriod(2, p, "quarterly", joinDate));

    expect(amounts).toEqual([1, 2, 2, 2]);
    expect(amounts.reduce((a, b) => a + b, 0)).toBe(7);
  });
});

describe("menstrual WFH", () => {
  it("credits 2 days a month", () => {
    expect(MONTHLY_MENSTRUAL_WFH_CREDIT).toBe(2);
  });

  it("knows the bounds of the current month, across a year boundary", () => {
    const { start, end } = monthBounds(utc("2026-12-17"));
    expect(ymd(start)).toBe("2026-12-01");
    expect(ymd(end)).toBe("2027-01-01");
  });

  it("only ever credits the current month, since earlier months have lapsed", () => {
    const periods = menstrualAccrualPeriodStarts(utc("2024-03-01"), utc("2026-11-17"));
    expect(periods.map(ymd)).toEqual(["2026-11-01"]);
  });

  it("credits the join month for someone who joined this month", () => {
    const periods = menstrualAccrualPeriodStarts(utc("2026-11-10"), utc("2026-11-20"));
    expect(periods.map(ymd)).toEqual(["2026-11-01"]);
  });

  it("drops last month the day a new month opens", () => {
    const periods = menstrualAccrualPeriodStarts(utc("2026-01-01"), utc("2026-12-01"));
    expect(periods.map(ymd)).toEqual(["2026-12-01"]);
  });

  it("credits nothing before someone has joined", () => {
    expect(menstrualAccrualPeriodStarts(utc("2027-02-01"), utc("2026-12-15"))).toEqual([]);
  });
});

describe("workingLeaveDates", () => {
  const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  // Thursday 10 Dec 2026 to Monday 14 Dec 2026.
  const range = ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"].map(d);

  it("drops the weekend from a Thursday to Monday range", () => {
    expect(workingLeaveDates(range, []).map((x) => x.toISOString().slice(0, 10))).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-14",
    ]);
  });

  it("also drops fixed holidays", () => {
    expect(workingLeaveDates(range, [d("2026-12-11")])).toHaveLength(2);
  });

  it("returns nothing for a weekend-only range", () => {
    expect(workingLeaveDates([d("2026-12-12"), d("2026-12-13")], [])).toEqual([]);
  });
});

describe("clashingLeaveDays", () => {
  const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  const day = d("2026-12-14");

  it("blocks any leave on a day that already has a full day", () => {
    const booked = [{ leaveDate: day, dayPart: "full" }];
    expect(clashingLeaveDays([day], "full", booked)).toHaveLength(1);
    expect(clashingLeaveDays([day], "first_half", booked)).toHaveLength(1);
  });

  it("blocks a full day when a half day is already booked", () => {
    expect(clashingLeaveDays([day], "full", [{ leaveDate: day, dayPart: "second_half" }])).toHaveLength(1);
  });

  it("allows the other half but not the same half", () => {
    const booked = [{ leaveDate: day, dayPart: "first_half" }];
    expect(clashingLeaveDays([day], "second_half", booked)).toHaveLength(0);
    expect(clashingLeaveDays([day], "first_half", booked)).toHaveLength(1);
  });

  it("ignores other dates", () => {
    expect(clashingLeaveDays([day], "full", [{ leaveDate: d("2026-12-15"), dayPart: "full" }])).toHaveLength(0);
  });
});

describe("earliestLeaveDate", () => {
  it("is 15 days before today, across a month boundary", () => {
    expect(earliestLeaveDate(new Date("2026-12-11T00:00:00.000Z")).toISOString().slice(0, 10)).toBe("2026-11-26");
  });
});

describe("hasFloatingNotice", () => {
  const today = new Date("2026-12-11T00:00:00.000Z");
  it("accepts a holiday exactly a week away", () => {
    expect(hasFloatingNotice(new Date("2026-12-18T00:00:00.000Z"), today)).toBe(true);
  });
  it("rejects one six days away", () => {
    expect(hasFloatingNotice(new Date("2026-12-17T00:00:00.000Z"), today)).toBe(false);
  });
  it("takes requests for 1 January 2027 until 5 days after it", () => {
    const newYear = new Date("2027-01-01T00:00:00.000Z");
    for (const day of ["2026-12-28", "2026-12-31", "2027-01-01", "2027-01-06"]) {
      expect(hasFloatingNotice(newYear, new Date(`${day}T00:00:00.000Z`))).toBe(true);
    }
    expect(hasFloatingNotice(newYear, new Date("2027-01-07T00:00:00.000Z"))).toBe(false);
  });
  it("keeps the week's notice for other days, including later New Years", () => {
    expect(hasFloatingNotice(new Date("2027-01-02T00:00:00.000Z"), new Date("2026-12-31T00:00:00.000Z"))).toBe(false);
    expect(hasFloatingNotice(new Date("2028-01-01T00:00:00.000Z"), new Date("2027-12-31T00:00:00.000Z"))).toBe(false);
  });
});

describe("parseCalendarDate", () => {
  it("parses a calendar day as UTC midnight", () => {
    expect(parseCalendarDate("2026-12-15")?.toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });
  it("rejects timestamps, offsets and impossible days", () => {
    expect(parseCalendarDate("2026-12-15T10:00:00Z")).toBeNull();
    expect(parseCalendarDate("2026-12-15+05:30")).toBeNull();
    expect(parseCalendarDate("2026-02-31")).toBeNull();
    expect(parseCalendarDate("")).toBeNull();
  });
});

describe("2027 policy", () => {
  it("carries half the unused total, rounded down to a half day", () => {
    expect(carriedForwardAmount(7)).toBe(3.5);
    expect(carriedForwardAmount(3)).toBe(1.5);
    expect(carriedForwardAmount(2.5)).toBe(1);
    expect(carriedForwardAmount(0)).toBe(0);
    expect(carriedForwardAmount(-1)).toBe(0);
  });

  it("uses a monthly menstrual window until 2026 and a quarterly one from 2027", () => {
    expect(menstrualWindow(utc("2026-12-17"))).toEqual({ start: utc("2026-12-01"), end: utc("2027-01-01") });
    expect(menstrualWindow(utc("2027-02-10"))).toEqual({ start: utc("2027-01-01"), end: utc("2027-04-01") });
  });

  it("counts a run of days away across a weekend", () => {
    // Wed 6 Jan 2027 to Fri 8 Jan booked; new Mon 11 and Tue 12 make five in a row.
    const booked = [utc("2027-01-06"), utc("2027-01-07"), utc("2027-01-08")];
    expect(longestRunAway([utc("2027-01-11"), utc("2027-01-12")], booked, [])).toBe(5);
    expect(longestRunAway([utc("2027-01-11"), utc("2027-01-12"), utc("2027-01-13")], booked, [])).toBe(6);
  });

  it("lets a holiday bridge a run without counting it", () => {
    expect(longestRunAway([utc("2027-01-11")], [utc("2027-01-13")], [utc("2027-01-12")])).toBe(2);
  });

  it("stops a run at a working day in the office", () => {
    expect(longestRunAway([utc("2027-01-11")], [utc("2027-01-13")], [])).toBe(1);
  });

  it("puts the long-absence notice date two months out", () => {
    expect(longAbsenceNoticeDate(utc("2027-01-15"))).toEqual(utc("2027-03-15"));
  });
});

describe("floating holiday allowance", () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  it("gives the full cap to people employed all year", () => {
    expect(floatingHolidayAllowance(3, { employmentType: "full_time", joinDate: d("2025-06-01") }, 2027)).toBe(3);
  });
  it("gives interns one", () => {
    expect(floatingHolidayAllowance(3, { employmentType: "intern", joinDate: d("2025-06-01") }, 2027)).toBe(1);
    expect(floatingHolidayAllowance(0, { employmentType: "intern", joinDate: d("2025-06-01") }, 2027)).toBe(0);
  });
  it("pro-rates mid-year joiners to whole days", () => {
    expect(floatingHolidayAllowance(3, { employmentType: "full_time", joinDate: d("2027-07-01") }, 2027)).toBe(2);
    expect(floatingHolidayAllowance(3, { employmentType: "full_time", joinDate: d("2027-11-01") }, 2027)).toBe(1);
    expect(floatingHolidayAllowance(3, { employmentType: "full_time", joinDate: d("2027-12-20") }, 2027)).toBe(0);
  });
  it("gives interns one whenever they join", () => {
    expect(floatingHolidayAllowance(3, { employmentType: "intern", joinDate: d("2027-09-01") }, 2027)).toBe(1);
    expect(floatingHolidayAllowance(3, { employmentType: "intern", joinDate: d("2027-12-20") }, 2027)).toBe(1);
  });
  it("gives nothing for a year before they join", () => {
    expect(floatingHolidayAllowance(3, { employmentType: "full_time", joinDate: d("2028-01-05") }, 2027)).toBe(0);
  });
});
