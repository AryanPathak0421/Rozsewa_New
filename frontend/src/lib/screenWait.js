import { useSyncExternalStore } from "react";

/**
 * The waits the whole screen shows a loader for (components/ScreenLoader).
 * startWait() returns the function that ends it; one that is never ended goes
 * by itself, so nobody is left behind a loader.
 */
let waits = [];
const listeners = new Set();
const set = (next) => { waits = next; listeners.forEach((l) => l()); };

export const startWait = ({ limit = 60000, ...wait }) => {
  const one = { ...wait };
  const end = () => {
    clearTimeout(timer);
    if (waits.includes(one)) set(waits.filter((w) => w !== one));
  };
  const timer = setTimeout(end, limit);
  set([...waits, one]);
  return end;
};

const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const useScreenWait = () => useSyncExternalStore(subscribe, () => waits[waits.length - 1] || null);

// Requests worth stopping the screen for: money moves, or a second tap would
// send it twice. Everything else keeps its own small spinner.
const OPENING = { kind: "payment", title: "Opening payment", text: "Please wait a moment." };
const CONFIRMING = { kind: "payment", title: "Confirming your payment", text: "Please don't close the app or go back." };
const REQUESTS = [
  [/^\/(payment\/order|kit-store\/payment-order|provider\/banners\/order|tips\/order|welfare-fund\/order|insta\/jobs\/[^/]+\/payment-order)$/, OPENING],
  [/^\/(payment\/verify(-[a-z-]+)?|tips\/verify|welfare-fund\/verify)$/, CONFIRMING],
  [/^\/bazaar\/post$/, { kind: "send", title: "Posting your ad", text: "Please wait a moment." }],
  [/^\/bazaar\/unlock$/, { kind: "send", title: "Unlocking the contact", text: "Please wait a moment." }],
  [/^\/bookings$/, { kind: "send", title: "Placing your booking", text: "Please wait a moment." }],
  [/^\/(leads|insta\/jobs|provider\/withdraw)$/, { kind: "send", title: "Sending your request", text: "Please wait a moment." }],
];
export const waitForRequest = ({ method, url }) =>
  (String(method).toLowerCase() === "post" && REQUESTS.find(([path]) => path.test(url || ""))?.[1]) || null;
