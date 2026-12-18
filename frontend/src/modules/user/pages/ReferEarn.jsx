import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Gift,
  Share2,
  Copy,
  Check,
  Users,
  Coins,
  Trophy,
  Loader2,
  CheckCircle2,
  Clock,
  Ban,
  UserPlus,
  ShoppingBag,
  Link2,
  ChevronDown,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import { getDeviceId, inviteLink } from "@/lib/referral";

const WhatsAppIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.94.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.23-9.43 9.44-9.43a9.38 9.38 0 0 1 9.43 9.44c0 5.2-4.24 9.42-9.44 9.42m8.02-17.46A11.27 11.27 0 0 0 12.05.72C5.8.72.71 5.8.71 12.05c0 2 .52 3.95 1.52 5.66L.62 23.6l6.03-1.58a11.3 11.3 0 0 0 5.4 1.38h.01c6.25 0 11.34-5.09 11.34-11.34 0-3.03-1.18-5.88-3.33-8.02" />
  </svg>
);

const STATUS = {
  rewarded: {
    label: "Rewarded",
    icon: CheckCircle2,
    className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  pending: {
    label: "Pending",
    icon: Clock,
    className: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  blocked: {
    label: "Not eligible",
    icon: Ban,
    className: "bg-muted text-muted-foreground",
  },
};

const statusOf = (referral) =>
  referral.status || (referral.rewarded ? "rewarded" : "pending");

const initials = (name) =>
  String(name || "R")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "R";

const ReferEarn = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [applying, setApplying] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadReferral = async () => {
    const { data: referral } = await API.get("/coins/referral", {
      params: { deviceId: getDeviceId() },
    });
    setData(referral);
  };

  useEffect(() => {
    const load = async () => {
      try {
        await loadReferral();
      } catch (err) {
        toast({
          title: "Couldn't load your referral details",
          description: err.response?.data?.message || "Please try again.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const link = data?.referralCode ? inviteLink(data.referralCode) : "";
  // The link carries the code, so the friend's account is linked to this one
  // when they sign up through it — the bare site address linked nobody.
  const message = data?.referralCode
    ? `Join me on RozSewa for trusted home services. Sign up with my link (code ${data.referralCode}): ${link}`
    : "";

  const copyText = async (text, title) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title });
      return true;
    } catch {
      toast({ title: "Couldn't copy", description: "Please copy it manually.", variant: "destructive" });
      return false;
    }
  };

  const handleCopyCode = async () => {
    if (!data?.referralCode) return;
    if (await copyText(data.referralCode, "Referral code copied")) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (!message) return;
    // Native share sheet where the browser supports it, clipboard everywhere else.
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join me on RozSewa", text: message });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return; // the user closed the sheet
      }
    }
    copyText(message, "Invite link copied");
  };

  const handleWhatsApp = () => {
    if (!message) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  const handleApplyCode = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setApplying(true);
    try {
      const { data: result } = await API.post("/coins/referral/apply", {
        code: trimmed,
        deviceId: getDeviceId(),
      });
      toast({ title: "Referral code applied", description: result.message });
      setCode("");
      await loadReferral();
    } catch (err) {
      toast({
        title: "Couldn't apply that code",
        description: err.response?.data?.message || "Please check and try again.",
        variant: "destructive",
      });
    } finally {
      setApplying(false);
    }
  };

  const steps = data
    ? [
        { icon: Link2, text: "Invite your friends using your referral link." },
        { icon: UserPlus, text: "Your friend signs up through your link, and your code is added to their account." },
        { icon: ShoppingBag, text: `You get ${data.rewardCoins.toLocaleString("en-IN")} coins (worth ₹${data.rewardValue}) once they complete their first order.` },
      ]
    : [];

  const faqs = data
    ? [
        {
          q: "Who can I refer?",
          a: "Anyone who is new to RozSewa. Referrals from the same phone or account aren't eligible.",
        },
        {
          q: "When will I get my reward?",
          a: data.condition || `You get ${data.rewardCoins.toLocaleString("en-IN")} coins once your friend completes their first order.`,
        },
        {
          q: "How can I use my reward?",
          a: "Rewards are added as RozSewa Coins. Coins are reward points for RozSewa services and can't be withdrawn as cash.",
        },
      ]
    : [];

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-28 md:pb-10">
      <div className="hidden md:block"><TopNav /></div>
      <main className="mx-auto max-w-2xl md:px-4 md:py-6">
        {/* Hero — UC-style illustrated banner */}
        <section className="relative h-[220px] overflow-hidden bg-gradient-to-br from-violet-500 via-violet-600 to-indigo-600 md:rounded-3xl">
          <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-24 right-[-40px] h-64 w-64 rounded-full border-[28px] border-white/10" />
          <div className="pointer-events-none absolute right-10 top-8 text-white/30 text-3xl">✦</div>
          <div className="pointer-events-none absolute left-8 bottom-10 text-white/25 text-xl">✦</div>

          <button
            onClick={() => navigate("/profile")}
            aria-label="Back"
            className="absolute left-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur hover:bg-white/30"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {/* Ticket card */}
          <div className="absolute left-1/2 top-[58%] -translate-x-1/2 -translate-y-1/2 -rotate-[4deg]">
            <div className="relative flex h-[110px] w-[250px] overflow-hidden rounded-xl bg-white/95 shadow-2xl shadow-indigo-900/30">
              <div className="flex flex-1 flex-col justify-between p-3.5">
                <img src="/RozSewa.png" alt="RozSewa" className="h-6 w-auto self-start object-contain" />
                <p className="text-[22px] font-semibold leading-none tracking-tight text-slate-900">Invite &amp; Earn</p>
              </div>
              <div className="relative w-[70px] border-l-2 border-dashed border-violet-200 bg-violet-50 flex items-center justify-center">
                <span className="absolute -top-2 -left-2 h-4 w-4 rounded-full bg-violet-600" />
                <span className="absolute -bottom-2 -left-2 h-4 w-4 rounded-full bg-indigo-600" />
                <Gift className="h-8 w-8 text-violet-500" />
              </div>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
          </div>
        ) : !data ? (
          <div className="m-4 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Referral details aren't available right now.</p>
            <p className="mt-1 text-xs text-slate-500">Please check your connection and try again.</p>
          </div>
        ) : (
          <>
            {/* Headline + share */}
            <section className="px-5 pt-6 pb-6 text-center">
              <h1 className="text-[22px] font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">
                Earn ₹{data.rewardValue} reward for every successful referral
              </h1>
              <p className="mt-1.5 text-[13px] text-slate-500 dark:text-slate-400">
                {data.rewardCoins.toLocaleString("en-IN")} RozSewa Coins, added to your coin wallet
              </p>

              <div className="mt-5 flex items-stretch gap-2.5">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={handleShare}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-violet-700 text-[15px] font-semibold text-white shadow-sm hover:bg-violet-800"
                >
                  <Share2 className="h-4 w-4" />
                  Share invite link
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  onClick={handleWhatsApp}
                  aria-label="Share on WhatsApp"
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#25D366] text-white shadow-sm hover:brightness-95"
                >
                  <WhatsAppIcon className="h-6 w-6" />
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  onClick={() => copyText(link, "Invite link copied")}
                  aria-label="Copy invite link"
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm hover:opacity-90"
                >
                  <Link2 className="h-5 w-5" />
                </motion.button>
              </div>

              <button
                onClick={handleCopyCode}
                className="mx-auto mt-4 flex items-center gap-2 rounded-lg border border-dashed border-violet-300 dark:border-violet-700 px-3 py-1.5 text-[13px] text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-violet-500/10"
              >
                Your code
                <span className="font-mono font-bold tracking-[0.15em] text-slate-900 dark:text-white">{data.referralCode}</span>
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </section>

            <div className="h-2 bg-slate-100 dark:bg-slate-900" />

            {/* How it works */}
            <section className="px-5 py-6">
              <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">How it works</h2>
              <ul className="mt-4 space-y-4">
                {steps.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex gap-3.5">
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-700 dark:text-slate-300" strokeWidth={1.75} />
                    <p className="text-[14px] leading-relaxed text-slate-700 dark:text-slate-300">{text}</p>
                  </li>
                ))}
              </ul>
            </section>

            <div className="h-2 bg-slate-100 dark:bg-slate-900" />

            {/* Your referrals + stats */}
            <section className="px-5 py-6">
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">Your referrals</h2>
                <span className="text-[13px] text-slate-500">
                  {data.coinsEarned.toLocaleString("en-IN")} coins earned
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                {[
                  { icon: Users, value: data.totalReferred, label: "Referred", tone: "text-sky-600" },
                  { icon: Trophy, value: data.totalRewarded, label: "Rewarded", tone: "text-emerald-600" },
                  { icon: Clock, value: data.pending || 0, label: "Pending", tone: "text-amber-600" },
                ].map(({ icon: Icon, value, label, tone }) => (
                  <div key={label} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                    <Icon className={`h-4 w-4 ${tone}`} />
                    <p className="mt-2 text-xl font-semibold tabular-nums leading-none text-slate-900 dark:text-white">{value}</p>
                    <p className="mt-1 text-[12px] text-slate-500">{label}</p>
                  </div>
                ))}
              </div>

              {data.referrals.length === 0 ? (
                <p className="mt-4 text-[13px] text-slate-500">Friends who sign up with your link will appear here.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {data.referrals.map((referral, index) => {
                    const status = STATUS[statusOf(referral)] || STATUS.pending;
                    const StatusIcon = status.icon;
                    return (
                      <li key={`${referral.name}-${index}`} className="flex items-center gap-3 py-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 dark:bg-violet-500/15 text-sm font-semibold text-violet-700 dark:text-violet-300">
                          {initials(referral.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold text-slate-900 dark:text-white">
                            {referral.name || "RozSewa customer"}
                          </p>
                          <p className="text-[12px] text-slate-500">
                            Joined{" "}
                            {new Date(referral.joinedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                          </p>
                        </div>
                        <span
                          title={referral.blockedReason || ""}
                          className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {status.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Apply someone else's code — only offered while it can still count */}
            {!data.referredBy && data.totalReferred === 0 && (
              <>
                <div className="h-2 bg-slate-100 dark:bg-slate-900" />
                <section className="px-5 py-6">
                  <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">Were you invited by a friend?</h2>
                  <p className="mt-1 text-[13px] text-slate-500">
                    Enter their code before your first completed order so they get their reward.
                  </p>
                  <div className="mt-4 flex gap-2">
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => e.key === "Enter" && handleApplyCode()}
                      placeholder="Enter code"
                      maxLength={20}
                      aria-label="Friend's referral code"
                      className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 font-mono text-sm font-semibold uppercase tracking-widest text-slate-900 dark:text-white outline-none placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                    />
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      onClick={handleApplyCode}
                      disabled={applying || !code.trim()}
                      className="flex h-11 items-center gap-2 rounded-xl bg-violet-700 px-5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {applying && <Loader2 className="h-4 w-4 animate-spin" />}
                      Apply
                    </motion.button>
                  </div>
                </section>
              </>
            )}

            <div className="h-2 bg-slate-100 dark:bg-slate-900" />

            {/* FAQs */}
            <section className="px-5 py-6">
              <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">Frequently asked questions</h2>
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {faqs.map(({ q, a }) => (
                  <details key={q} className="group py-3.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[14px] font-semibold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
                      {q}
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">{a}</p>
                  </details>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
};

export default ReferEarn;
