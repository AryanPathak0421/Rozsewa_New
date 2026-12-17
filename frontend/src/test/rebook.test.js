import { describe, it, expect } from "vitest";
import { rebookCheckout } from "@/lib/rebook";

const provider = { _id: "p1", shopName: "Ravi Cleaners", providerCategory: "partner", vendorType: { name: "Cleaning" } };
const services = [{ _id: "s1", name: "Deep Clean", price: 1200, serviceType: ["home"] }, { _id: "s2", name: "Sofa Clean", price: 500 }];
const combos = [{ _id: "c1", name: "Full House", price: 2000 }];
const make = (b) => rebookCheckout({ booking: b, provider, services, combos });

describe("rebookCheckout", () => {
  it("opens the booked service at today's price, not whatever was in the cart", () => {
    const d = make({ serviceId: "s1", serviceName: "Deep Clean (Standard Service)", totalAmount: 900 });
    expect(d).toMatchObject({ providerId: "p1", serviceId: "s1", shopName: "Ravi Cleaners", total: 1200 });
    expect(d.items).toEqual([{ id: "s1", name: "Deep Clean (Standard Service)", price: 1200, qty: 1, duration: "30 min", expressPrice: 0, serviceType: ["home"] }]);
  });
  it("brings back every service of a multi-service booking", () => {
    const d = make({ serviceId: "s1", serviceName: "Deep Clean (Standard Service), Full House (Combo Offer)" });
    expect(d.items.map((i) => i.id)).toEqual(["s1", "c1"]);
    expect(d.total).toBe(3200);
  });
  it("gives nothing when the partner no longer offers it all", () => {
    expect(make({ serviceId: "gone", serviceName: "Window Wash (Standard Service)" })).toBeNull();
    expect(make({ serviceId: "s1", serviceName: "Deep Clean (Standard Service), Window Wash (Standard Service)" })).toBeNull();
  });
});
