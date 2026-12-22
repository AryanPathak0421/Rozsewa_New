import { describe, it, expect } from "vitest";
import { tilesFor, tileStatus, DEFAULT_TILES } from "@/lib/businessTiles";

const paths = (menu, sewak) => tilesFor(menu, sewak).map((t) => t.path.replace("/provider/", ""));

describe("Manage your business tiles", () => {
  it("shows partners and Sewaks their own tiles", () => {
    expect(paths(null, false)).not.toEqual(expect.arrayContaining(["skill-sessions"]));
    expect(paths(null, false)).toEqual(expect.arrayContaining(["leads", "staff", "banner-promotions", "99card"]));
    expect(paths([], true)).toEqual(expect.arrayContaining(["skill-sessions", "kit-store"]));
    for (const p of ["leads", "staff", "banner-promotions", "99card"]) expect(paths(null, true)).not.toContain(p);
  });
  it("fills whole rows for both", () => {
    expect(paths(null, false)).toHaveLength(12);
    expect(paths(null, true)).toHaveLength(10);
  });
  it("keeps the menu the server sends", () => {
    expect(tilesFor([{ title: "Mera wallet", path: "/provider/wallet" }], false)[0].title).toBe("Mera wallet");
  });
  it("falls back to the description until the figures arrive", () => {
    for (const t of DEFAULT_TILES) {
      expect(tileStatus(t.path, null)).toBeNull();
      expect(tileStatus(t.path, {})).toBeNull();
    }
  });
  it("says what is happening in plain words", () => {
    const at = (p, s) => tileStatus(`/provider/${p}`, s);
    expect(at("services", { services: { total: 0 } })).toEqual({ text: "Add your first service", tone: "act" });
    expect(at("services", { services: { total: 0, fromCatalogue: true } })).toBeNull();
    expect(at("services", { services: { total: 1, combos: 2 } }).text).toBe("1 service · 2 combos");
    expect(at("availability", { hours: { always: false, saved: true, today: { start: "09:00", end: "18:30" } } }).text).toBe("9 am – 6:30 pm");
    expect(at("availability", { hours: { always: false, saved: true, today: null } }).text).toBe("Closed today");
    expect(at("availability", { hours: { always: false, saved: false, today: null } }).tone).toBe("act");
    expect(at("wallet", { wallet: { withdrawable: 125000, due: 0 } }).text).toBe("₹1,25,000 to withdraw");
    expect(at("wallet", { wallet: { withdrawable: 50, due: 40 } })).toEqual({ text: "₹40 due", tone: "act" });
    expect(at("leads", { leads: { open: 3, needsBalance: false } })).toEqual({ text: "3 new leads", tone: "new" });
    expect(at("documents", { documents: { approved: true, rejected: 1 } }).tone).toBe("act");
    expect(at("reviews", { reviews: { total: 0, average: 0 } }).text).toBe("No reviews yet");
  });
});
