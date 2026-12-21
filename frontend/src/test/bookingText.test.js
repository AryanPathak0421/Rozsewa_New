import { describe, it, expect } from "vitest";
import { actionToast, requestWhen } from "@/lib/bookingText";

describe("what the partner is told after an action", () => {
  it("uses real words for every step", () => {
    expect(actionToast("accept")).toBe("Booking accepted");
    expect(actionToast("on_the_way")).toBe("You're on the way");
    expect(actionToast("completed")).toBe("Payment confirmed");
    expect(actionToast("complete")).toBe("Booking completed");
    expect(actionToast("reject")).toBe("Booking rejected");
    expect(actionToast("something_new")).toBe("Booking updated");
  });
});

describe("when a requested job is", () => {
  const now = new Date(2026, 11, 19, 11, 50);
  it("says today and tomorrow, and a full date after that", () => {
    expect(requestWhen("2026-12-19", "12:00 PM", now)).toBe("Today, 12:00 PM");
    expect(requestWhen("2026-12-20", "6:30 PM", now)).toBe("Tomorrow, 6:30 PM");
    expect(requestWhen("2026-12-25", "9:00 AM", now)).toBe("Fri, 25 Dec, 9:00 AM");
  });
  it("handles instant jobs and missing parts", () => {
    expect(requestWhen("ASAP", "ASAP", now)).toBe("As soon as possible");
    expect(requestWhen("2026-12-19", "", now)).toBe("Today");
    expect(requestWhen("", "", now)).toBe("");
  });
});
