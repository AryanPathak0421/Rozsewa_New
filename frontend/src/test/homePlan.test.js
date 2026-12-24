import { describe, it, expect } from "vitest";
import { pickHomePlan } from "@/lib/homePlan";

const plan = (o) => ({ _id: o.name, price: 100, isActive: true, category: null, ...o });

describe("the plan on the partner home banner", () => {
  it("shows nothing when admin has made no plan", () => {
    expect(pickHomePlan([], null)).toBeNull();
    expect(pickHomePlan(null, null)).toBeNull();
  });
  it("shows an active plan even when it does not lower the commission", () => {
    expect(pickHomePlan([plan({ name: "Leads", leadCredits: 10 })], null)).toMatchObject({ name: "Leads", lowersCommission: false });
  });
  it("puts the plan that lowers the commission first", () => {
    const plans = [plan({ name: "Cheap", price: 50 }), plan({ name: "Gold", price: 499 })];
    expect(pickHomePlan(plans, { planId: "Gold" })).toMatchObject({ name: "Gold", lowersCommission: true });
  });
  it("then the category's own plan, then the cheapest", () => {
    const plans = [plan({ name: "General", price: 10 }), plan({ name: "Own B", price: 90, category: "c" }), plan({ name: "Own A", price: 80, category: "c" })];
    expect(pickHomePlan(plans, null).name).toBe("Own A");
  });
  it("leaves out switched-off and free plans", () => {
    expect(pickHomePlan([plan({ name: "Off", isActive: false }), plan({ name: "Zero", price: 0 })], null)).toBeNull();
  });
});
