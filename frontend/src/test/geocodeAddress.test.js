import { describe, it, expect, vi, afterEach } from "vitest";
import { geocodeAddress } from "@/lib/geocodeAddress";

const answer = (results, status = "OK") => {
  const geocode = vi.fn((q, cb) => cb(results, status));
  window.google = { maps: { Geocoder: function () { this.geocode = geocode; } } };
  return geocode;
};
const at = (lat, lng, types) => ({ types, geometry: { location: { lat: () => lat, lng: () => lng } } });
const INDORE = { street: "MG Road", city: "Indore", state: "Madhya Pradesh", pincode: "452001" };
afterEach(() => { delete window.google; });

describe("geocodeAddress", () => {
  it("finds the typed address as [lng, lat], in India only", async () => {
    const geocode = answer([at(22.71, 75.85, ["postal_code"])]);
    expect(await geocodeAddress(INDORE)).toEqual([75.85, 22.71]);
    expect(geocode.mock.calls[0][0].componentRestrictions.country).toBe("IN");
    expect(geocode.mock.calls[0][0].address).toContain("452001");
  });
  it("gives nothing rather than a made-up place", async () => {
    answer([], "ZERO_RESULTS");
    expect(await geocodeAddress(INDORE)).toBeNull();
    answer([at(20.5, 78.9, ["country", "political"])]);
    expect(await geocodeAddress(INDORE)).toBeNull();
    delete window.google;
    expect(await geocodeAddress(INDORE)).toBeNull();
  });
});
