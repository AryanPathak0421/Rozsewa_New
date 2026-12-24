import { useScrollLock } from "@/lib/scrollLock";
import { useState, useEffect } from "react";
import { X, Eye, EyeOff, ShieldCheck, Loader2, CheckCircle2 } from "lucide-react";
import API from "@/lib/api";

// Self-contained "Forgot Password" flow:
//   1. enter mobile  -> POST /auth/send-otp
//   2. enter OTP + new password -> POST /auth/forgot-password
// Backend verifies the OTP and resets the account password.
const ForgotPasswordModal = ({ open, onClose, defaultMobile = "" }) => {
  const [step, setStep] = useState(1);
  useScrollLock(!!open);
  const [mobile, setMobile] = useState(defaultMobile);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (open) {
      // reset each time it opens
      setStep(1); setOtp(""); setPassword(""); setConfirm("");
      setError(""); setDone(false); setCountdown(0);
      setMobile(defaultMobile || "");
    }
  }, [open, defaultMobile]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  if (!open) return null;

  const sendOtp = async () => {
    setError("");
    if (!/^[6-9]\d{9}$/.test(mobile)) { setError("Enter a valid 10-digit mobile number."); return; }
    setLoading(true);
    try {
      await API.post("/auth/send-otp", { mobile });
      setStep(2);
      setCountdown(30);
    } catch (err) {
      setError(err.response?.data?.message || "Could not send OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    setError("");
    if (otp.length !== 6) { setError("Enter the 6-digit OTP."); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setLoading(true);
    try {
      await API.post("/auth/forgot-password", { mobile, otp, newPassword: password, type: "customer" });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.message || "Could not reset password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 text-muted-foreground hover:text-foreground">
          <X className="h-5 w-5" />
        </button>

        {done ? (
          <div className="flex flex-col items-center text-center py-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-500/20 mb-4">
              <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h3 className="text-lg font-black text-foreground">Password reset!</h3>
            <p className="mt-1 text-sm text-muted-foreground">You can now log in with your new password.</p>
            <button onClick={onClose} className="mt-5 w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground hover:opacity-90 transition">
              Back to Login
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h3 className="text-lg font-black text-foreground">Reset Password</h3>
            </div>
            <p className="text-xs text-muted-foreground mb-5">
              {step === 1
                ? "Enter your registered mobile number to get a verification code."
                : `Enter the code sent to ${mobile} and your new password.`}
            </p>

            {step === 1 ? (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider">Mobile Number</label>
                <input
                  type="tel" inputMode="numeric" value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10-digit number"
                  className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm font-semibold focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground"
                />
                {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
                <button onClick={sendOtp} disabled={loading}
                  className="mt-1 w-full flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground hover:opacity-90 transition disabled:opacity-60">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Send OTP
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider">Verification Code</label>
                <input
                  type="text" inputMode="numeric" value={otp} maxLength={6}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                  className="w-full text-center tracking-[0.4em] rounded-xl border border-border bg-background py-3 text-xl font-bold focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/40"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">Code works for 5 minutes</span>
                  <button type="button" disabled={countdown > 0} onClick={sendOtp}
                    className="text-[11px] font-bold text-primary disabled:text-muted-foreground hover:underline">
                    {countdown > 0 ? `Resend in ${countdown}s` : "Resend OTP"}
                  </button>
                </div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider">New Password</label>
                <div className="relative">
                  <input
                    type={showPw ? "text" : "password"} value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="h-11 w-full rounded-xl border border-border bg-background px-4 pr-12 text-sm font-semibold focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground"
                  />
                  <button type="button" onClick={() => setShowPw(!showPw)}
                    className="absolute inset-y-0 right-3 flex items-center text-muted-foreground hover:text-foreground">
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <input
                  type={showPw ? "text" : "password"} value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Confirm new password"
                  className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm font-semibold focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground"
                />
                {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
                <button onClick={resetPassword} disabled={loading}
                  className="mt-1 w-full flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground hover:opacity-90 transition disabled:opacity-60">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Reset Password
                </button>
                <button onClick={() => setStep(1)} className="w-full text-center text-[11px] font-bold text-muted-foreground hover:text-foreground">
                  Change mobile number
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordModal;
