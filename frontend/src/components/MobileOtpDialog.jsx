import { useScrollLock } from "@/lib/scrollLock";
import { useEffect, useRef, useState } from "react";
import { Loader2, ShieldCheck, X } from "lucide-react";
import API from "@/lib/api";
import { onMobileOtpAsked } from "@/lib/mobileOtp";

const MobileOtpDialog = () => {
  const [ask, setAsk] = useState(null); // { mobile, done }
  useScrollLock(!!ask);
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const current = useRef(null);

  const send = async (mobile) => {
    setBusy(true);
    setMessage("");
    try {
      await API.post("/auth/send-otp", { mobile });
      setWait(30);
    } catch (err) {
      setMessage(err.response?.data?.message || "Could not send the OTP. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => onMobileOtpAsked((next) => {
    current.current?.done(false);
    current.current = next;
    setAsk(next);
    setOtp("");
    send(next.mobile);
  }), []);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!ask) return null;

  const finish = (proved) => {
    current.current = null;
    setAsk(null);
    ask.done(proved);
  };

  const verify = async (e) => {
    e.preventDefault();
    if (otp.length !== 6 || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await API.post("/auth/verify-otp", { mobile: ask.mobile, otp });
      finish(true);
    } catch (err) {
      setMessage(err.response?.data?.message || "Could not check the OTP. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Verify mobile number" className="fixed inset-0 z-[10000] flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center">
      <form onSubmit={verify} className="relative w-full max-w-sm space-y-4 rounded-3xl border border-border bg-card p-6 text-center shadow-2xl">
        <button type="button" aria-label="Close" onClick={() => finish(false)} className="absolute right-4 top-4 rounded-full bg-muted p-2 text-muted-foreground">
          <X className="h-4 w-4" />
        </button>
        <ShieldCheck className="mx-auto h-10 w-10 text-emerald-600" />
        <div>
          <h2 className="text-lg font-black text-foreground">Verify your mobile number</h2>
          <p className="mt-1 text-xs font-medium text-muted-foreground">Enter the 6-digit code sent to +91 {ask.mobile}.</p>
        </div>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="6-digit OTP"
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full rounded-xl border border-border bg-background px-4 py-3 text-center text-lg font-black tracking-[0.4em] text-foreground outline-none focus:border-emerald-500"
        />
        {message && <p className="text-xs font-bold text-red-600">{message}</p>}
        <button type="submit" disabled={busy || otp.length !== 6} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-black text-white disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Verify
        </button>
        <button type="button" disabled={busy || wait > 0} onClick={() => send(ask.mobile)} className="text-xs font-bold text-emerald-700 disabled:text-muted-foreground dark:text-emerald-400">
          {wait > 0 ? `Send again in ${wait}s` : "Send again"}
        </button>
      </form>
    </div>
  );
};

export default MobileOtpDialog;
