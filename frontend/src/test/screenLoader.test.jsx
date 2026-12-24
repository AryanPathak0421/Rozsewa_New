import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import API from "@/lib/api";
import ScreenLoader from "@/components/ScreenLoader";
import { startWait, waitForRequest } from "@/lib/screenWait";

const loader = () => screen.queryByRole("alertdialog");
const send = async (url, { fails, method = "post" } = {}) => {
  let answer;
  const adapter = (config) => new Promise((ok, no) => {
    answer = () => (fails ? no(Object.assign(new Error("no"), { config })) : ok({ data: {}, config, headers: {}, status: 200 }));
  });
  let done;
  await act(async () => { done = API.request({ url, method, adapter }).catch(() => {}); await new Promise((r) => setTimeout(r, 0)); });
  return () => act(async () => { answer(); await done; });
};

describe("the loader over the whole screen", () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("stays while a payment is opened and confirmed, and goes with the answer", async () => {
    render(<ScreenLoader />);
    let answer = await send("/payment/order");
    expect(loader().textContent).toMatch(/Opening payment/);
    await answer();
    expect(loader()).toBeNull();
    answer = await send("/payment/verify-wallet");
    expect(loader().textContent).toMatch(/Confirming your payment/);
    await answer();
    expect(loader()).toBeNull();
  });

  it("goes when the request fails", async () => {
    render(<ScreenLoader />);
    const answer = await send("/bookings", { fails: true });
    expect(loader()).toBeTruthy();
    await answer();
    expect(loader()).toBeNull();
  });

  it("does not come up for work done in the background", () => {
    for (const url of ["/payment/wallet/reconcile", "/leads/draft", "/insta/provider/ping", "/upload", "/insta/quote"]) expect(waitForRequest({ method: "post", url })).toBeNull();
    expect(waitForRequest({ method: "get", url: "/bookings" })).toBeNull();
    expect(waitForRequest({ method: "post", url: "/insta/jobs/abc/payment-order" })).toBeTruthy();
  });

  it("goes by itself when nobody ends it, and two waits do not end each other", () => {
    vi.useFakeTimers();
    render(<ScreenLoader />);
    let endFirst;
    act(() => { endFirst = startWait({ title: "First", limit: 5000 }); startWait({ title: "Second", limit: 9000 }); });
    act(() => endFirst());
    expect(loader().textContent).toMatch(/Second/);
    act(() => { vi.advanceTimersByTime(9001); });
    expect(loader()).toBeNull();
  });

  // Only what runs by itself, or shows its own wait, may ask the phone directly.
  it("every button that asks for the location shows it", () => {
    const own = ["InstaPresence.jsx", "MapSheet.jsx", "AuthContext.jsx", "useProviderAutoLocation.js", "liveLocation.js", "ProviderDashboard.jsx",
      "ProviderInstaWork.jsx", "ProviderLogin.jsx", "TopNav.jsx", "LeadRequirementForm.jsx"];
    const files = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
    const direct = files("src").filter((f) => /\.jsx?$/.test(f) && !f.includes("test") && readFileSync(f, "utf8").includes("getCurrentPosition(")).map((f) => f.split(/[\\/]/).pop());
    expect(direct.filter((f) => !own.includes(f))).toEqual([]);
  });
});
