import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import fs from "fs";
import path from "path";
import { openMap, mapUrl, isInApp } from "@/lib/openMap";
import MapSheet from "@/components/MapSheet";

const APP = "Mozilla/5.0 (Linux; Android 14; 2201; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36";
const CHROME = "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const as = (ua) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(dir, f.name)) : [path.join(dir, f.name)]));

describe("opening a place on the map", () => {
  afterEach(() => vi.restoreAllMocks());

  it("tells the phone app from a browser", () => {
    as(APP); expect(isInApp()).toBe(true);
    as(CHROME); expect(isInApp()).toBe(false);
    as("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"); expect(isInApp()).toBe(true);
    as("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"); expect(isInApp()).toBe(false);
  });

  it("opens Google Maps in a browser", () => {
    as(CHROME);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    openMap({ lat: 26.8, lng: 80.9 }, { directions: true });
    expect(open).toHaveBeenCalledWith("https://www.google.com/maps/dir/?api=1&destination=26.8%2C80.9", "_blank", "noopener");
    expect(mapUrl("MG Road, Indore")).toBe("https://www.google.com/maps/search/?api=1&query=MG%20Road%2C%20Indore");
  });

  it("shows the map inside the app, which cannot open Google Maps, and never leaves the page", () => {
    as(APP);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<MapSheet />);
    act(() => openMap("MG Road, Indore"));
    expect(open).not.toHaveBeenCalled();
    const map = screen.getByTitle("Map");
    expect(map.getAttribute("src")).toBe("https://maps.google.com/maps?q=MG%20Road%2C%20Indore&z=15&output=embed");
    expect(map.getAttribute("sandbox")).not.toMatch(/popups|top-navigation/);
    fireEvent.click(screen.getByLabelText("Close map"));
    expect(screen.queryByTitle("Map")).toBeNull();
  });

  it("is the only way partner and customer screens open a map", () => {
    const direct = ["provider", "user"].flatMap((m) => files(path.resolve("src/modules", m)))
      .filter((f) => /window\.open\([^;]*(google\.com\/maps|maps:\/\/)|href=\{`https:\/\/www\.google\.com\/maps/s.test(fs.readFileSync(f, "utf8")));
    expect(direct).toEqual([]);
  });

  it("a shop booking has no map: the customer comes to the partner", () => {
    const card = fs.readFileSync(path.resolve("src/modules/provider/components/RecentBookingsList.jsx"), "utf8");
    expect(card).toMatch(/req\.serviceLocation !== 'shop' && \(\s*<button[\s\S]{0,700}Live map/);
  });
});
