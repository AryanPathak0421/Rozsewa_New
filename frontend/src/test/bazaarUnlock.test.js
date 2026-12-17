import { describe, it, expect, vi } from "vitest";
import { tryWalletUnlock } from "@/lib/bazaarUnlock";

const apiWith = (impl) => ({ post: vi.fn(impl) });

describe("tryWalletUnlock", () => {
  it("unlocks from the wallet on success", async () => {
    const api = apiWith(async () => ({ data: { success: true, data: { phone: "999" } } }));
    const r = await tryWalletUnlock(api, "ad1", "offer1");
    expect(api.post).toHaveBeenCalledWith("/bazaar/unlock", { adId: "ad1", offerId: "offer1" });
    expect(r).toMatchObject({ ok: true });
    expect(r.data).toEqual({ phone: "999" });
  });

  it("signals an online fallback when the wallet balance is too low (402)", async () => {
    const api = apiWith(async () => { throw { response: { status: 402, data: { message: "Insufficient balance" } } }; });
    const r = await tryWalletUnlock(api, "ad1", "offer1");
    expect(r).toMatchObject({ ok: false, needOnline: true });
  });

  it("reports a clear message when the deal is not locked (no online fallback)", async () => {
    const api = apiWith(async () => { throw { response: { status: 403, data: { code: "DEAL_NOT_LOCKED" } } }; });
    const r = await tryWalletUnlock(api, "ad1", "offer1");
    expect(r.ok).toBe(false);
    expect(r.needOnline).toBeFalsy();
    expect(r.message).toMatch(/agree on a price/i);
  });

  it("surfaces a generic server message on other errors, without an online fallback", async () => {
    const api = apiWith(async () => { throw { response: { status: 500, data: { message: "boom" } } }; });
    const r = await tryWalletUnlock(api, "ad1", "offer1");
    expect(r).toMatchObject({ ok: false, message: "boom" });
    expect(r.needOnline).toBeFalsy();
  });
});
