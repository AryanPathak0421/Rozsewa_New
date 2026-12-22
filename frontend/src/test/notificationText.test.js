import { describe, it, expect } from "vitest";
import { tidyNotification, notificationTime, groupNotifications, partnerNotificationLink } from "@/lib/notificationText";

const now = new Date(2026, 0, 1, 10, 0);

describe("partner notifications", () => {
  it("tidies booking codes and the ordinary tier", () => {
    expect(tidyNotification("User has cancelled booking #a50995 for Deep Clean (Standard Service).")).toBe("User has cancelled booking #A50995 for Deep Clean.");
    expect(tidyNotification(null)).toBe("");
  });
  it("groups by day across a new year, and drops empty days", () => {
    const list = [{ _id: 1, createdAt: new Date(2026, 0, 1, 9) }, { _id: 2, createdAt: new Date(2025, 11, 31, 23) }, { _id: 3, createdAt: new Date(2025, 11, 1) }];
    expect(groupNotifications(list, now).map((g) => [g.label, g.items.map((n) => n._id)])).toEqual([["Today", [1]], ["Yesterday", [2]], ["Earlier", [3]]]);
    expect(groupNotifications([], now)).toEqual([]);
  });
  it("gives the date only where the heading does not", () => {
    expect(notificationTime(new Date(2026, 0, 1, 9, 5), now)).toMatch(/^9:05/);
    expect(notificationTime(new Date(2025, 11, 1, 9, 5), now)).toMatch(/1 Dec.*2025.*9:05/);
    expect(notificationTime("rubbish", now)).toBe("");
  });
  it("opens the right page", () => {
    expect(partnerNotificationLink({ type: "booking", link: "/provider/documents" })).toBe("/provider/documents");
    expect(partnerNotificationLink({ type: "booking", link: "/my-bookings" })).toBe("/provider/bookings");
    expect(partnerNotificationLink({ type: "cancel" })).toBe("/provider/bookings");
    expect(partnerNotificationLink({ type: "kit_order" })).toBe("/provider/kit-store");
    expect(partnerNotificationLink({ type: "system" })).toBe("");
  });
});
