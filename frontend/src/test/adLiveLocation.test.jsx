import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ScreenLoader from "@/components/ScreenLoader";
import AddScrap from "@/modules/user/pages/Scrap/AddScrap";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/hooks/use-toast", () => ({ toast, useToast: () => ({ toast }) }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { _id: "me" } }) }));
vi.mock("@/lib/api", () => ({ default: { get: vi.fn(async () => ({ data: { success: true, data: [] } })) } }));

const place = { display_name: "42 MG Road, Indore", address: { suburb: "MG Road", city: "Indore", state: "Madhya Pradesh" } };
let found, failed;
const loader = () => screen.queryByRole("alertdialog");
const wait = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const start = async () => {
  render(<MemoryRouter><AddScrap /><ScreenLoader /></MemoryRouter>);
  await wait(10);
  fireEvent.click(screen.getByRole("button", { name: /fetch live location/i }));
};
const city = () => screen.getByPlaceholderText("e.g. Mumbai").value;

describe("Fetch Live Location on the ad form", () => {
  beforeEach(() => {
    vi.useFakeTimers(); toast.mockClear(); window.scrollTo = () => {};
    found = failed = null;
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (ok, no) => { found = () => ok({ coords: { latitude: 22.7, longitude: 75.8 } }); failed = no; } } });
    global.fetch = vi.fn(async () => ({ json: async () => place }));
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("shows a loader on the whole screen until the address is filled in", async () => {
    await start();
    expect(loader()).toBeTruthy();
    await act(async () => found());
    await wait(10);
    expect(loader()).toBeNull();
    expect(city()).toBe("Indore");
  });

  it("takes the loader away and says why when the location is refused", async () => {
    await start();
    await act(async () => failed({ code: 1, message: "User denied Geolocation" }));
    await wait(10);
    expect(loader()).toBeNull();
    expect(JSON.stringify(toast.mock.calls)).toMatch(/permission/i);
  });

  it("never stays for ever when the phone does not answer", async () => {
    await start();
    await wait(31000);
    expect(loader()).toBeNull();
    expect(toast).toHaveBeenCalled();
  });

  it("never stays for ever when the address does not come", async () => {
    global.fetch = vi.fn(() => new Promise(() => {}));
    await start();
    await act(async () => found());
    await wait(31000);
    expect(loader()).toBeNull();
    expect(toast).toHaveBeenCalled();
  });

  it("can be cancelled, and a late answer then changes nothing", async () => {
    await start();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(loader()).toBeNull();
    await act(async () => found());
    await wait(10);
    expect(city()).toBe("");
  });
});
