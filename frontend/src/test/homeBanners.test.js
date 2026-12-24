import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { pickTopBanners, readHomeBanners, saveHomeBanners } from "@/lib/homeBanners";

const stock = [{ id: 1, title: "Stock" }];
const own = [{ id: "a", title: "Insta Work", image: "x.jpg", video: "x.mp4" }];

describe("the banner at the top of the home page", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("never shows the stock picture while the admin's banners are on their way", () => {
    expect(pickTopBanners([], false, stock)).toEqual([]);
    expect(pickTopBanners(own, false, stock)).toBe(own);
    expect(pickTopBanners(own, true, stock)).toBe(own);
    expect(pickTopBanners([], true, stock)).toBe(stock); // the admin has none
  });

  it("opens with the banners seen last time", () => {
    expect(readHomeBanners()).toEqual([]);
    saveHomeBanners(own);
    expect(readHomeBanners()).toEqual(own);
    saveHomeBanners([]); // the admin removed them all
    expect(readHomeBanners()).toEqual([]);
  });

  it("copes with a damaged or full store", () => {
    localStorage.setItem("rozsewa_home_banners", "{oops");
    expect(readHomeBanners()).toEqual([]);
    localStorage.setItem("rozsewa_home_banners", '{"a":1}');
    expect(readHomeBanners()).toEqual([]);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    expect(() => saveHomeBanners(own)).not.toThrow();
  });
});
