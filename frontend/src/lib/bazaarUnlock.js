// Unlocking a Bazaar contact is paid from the buyer's wallet first (the same
// endpoint the ad page uses). Only when the wallet has too little balance does
// the caller fall back to an online payment. Kept as a pure function so the
// wallet-first / online-fallback decision can be tested without the component.
export async function tryWalletUnlock(api, adId, offerId) {
  try {
    const res = await api.post("/bazaar/unlock", { adId, offerId });
    return { ok: !!res?.data?.success, data: res?.data?.data };
  } catch (err) {
    const status = err?.response?.status;
    const code = err?.response?.data?.code;
    if (status === 402) {
      // Not enough wallet balance — let the caller pay online instead.
      return { ok: false, needOnline: true };
    }
    if (code === "DEAL_NOT_LOCKED") {
      return { ok: false, message: "You can only unlock contact after both parties agree on a price." };
    }
    return { ok: false, message: err?.response?.data?.message || "Failed to unlock contact" };
  }
}
