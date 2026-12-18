import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Coins,
  TrendingUp,
  TrendingDown,
  Clock,
  RotateCcw,
  Loader2,
  AlertTriangle,
  Lock,
  Gift,
  ShoppingBag,
  Ban,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import API from "@/lib/api";

/**
 * The RozSewa Coins wallet dashboard, shared by the customer and
 * Partner/Sewak pages. Both roles see the same balance, aggregates and ledger;
 * only what the coins may be spent on differs, and the server tells us which
 * that is (`redeemableFor`) rather than the client inferring it from the role.
 */

const SOURCE_LABELS = {
  REFERRAL_REWARD: "Referral reward",
  FIRST_ORDER: "First order reward",
  TARGET_ACHIEVEMENT: "Target achieved",
  ORDER_DISCOUNT: "Order discount",
  SUB_DISCOUNT: "Subscription discount",
  CLAWBACK: "Reward reversed",
  REFUND: "Refunded",
  EXPIRY: "Expired",
  ADMIN_ADJUSTMENT: "Adjustment by RozSewa",
};

const TYPE_STYLES = {
  CREDIT: { sign: "+", cls: "text-emerald-600 dark:text-emerald-400", icon: ArrowDownLeft, bg: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" },
  DEBIT: { sign: "−", cls: "text-slate-900 dark:text-white", icon: ArrowUpRight, bg: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
  REVERSAL: { sign: "−", cls: "text-rose-600 dark:text-rose-400", icon: RotateCcw, bg: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400" },
  EXPIRY: { sign: "−", cls: "text-amber-600 dark:text-amber-400", icon: Clock, bg: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" },
};

// Written out in full rather than interpolated — Tailwind only ships classes
// it can find as literal strings in the source.
const TONE_CLASSES = {
  emerald: "text-emerald-600 dark:text-emerald-400",
  blue: "text-blue-600 dark:text-blue-400",
  amber: "text-amber-600 dark:text-amber-400",
  slate: "text-slate-500 dark:text-slate-400",
};

const StatTile = ({ icon: Icon, label, value, tone = "slate" }) => (
  <div className="px-2 py-3.5 text-center">
    <Icon className={`mx-auto h-4 w-4 ${TONE_CLASSES[tone] || TONE_CLASSES.slate}`} />
    <p className="mt-1.5 text-[17px] font-semibold tabular-nums text-slate-900 dark:text-white">
      {(value || 0).toLocaleString("en-IN")}
    </p>
    <p className="text-[11.5px] text-slate-500 dark:text-slate-400">{label}</p>
  </div>
);

const CoinWalletPanel = () => {
  const [wallet, setWallet] = useState(null);
  const [entries, setEntries] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [w, h] = await Promise.all([
          API.get("/coins/wallet"),
          API.get("/coins/history?page=1&limit=20"),
        ]);
        setWallet(w.data);
        setEntries(h.data.entries || []);
        setPages(h.data.pages || 1);
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "We couldn't load your coins right now.",
        );
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const loadMore = async () => {
    const next = page + 1;
    setLoadingMore(true);
    try {
      const { data } = await API.get(`/coins/history?page=${next}&limit=20`);
      setEntries((prev) => [...prev, ...(data.entries || [])]);
      setPage(next);
      setPages(data.pages || next);
    } catch (err) {
      // Leave what's already loaded on screen.
    } finally {
      setLoadingMore(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
      </div>
    );
  }

  if (error || !wallet) {
    return (
      <div className="rounded-2xl border border-slate-200 p-8 text-center dark:border-slate-800">
        <AlertTriangle className="mx-auto h-8 w-8 text-slate-400" />
        <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-300">{error}</p>
      </div>
    );
  }

  if (!wallet.enabled) {
    return (
      <div className="rounded-2xl border border-slate-200 p-8 text-center dark:border-slate-800">
        <Coins className="mx-auto h-8 w-8 text-slate-400" />
        <p className="mt-3 text-[14px] text-slate-600 dark:text-slate-300">
          The RozSewa Coins programme isn't active right now.
        </p>
      </div>
    );
  }

  const spendOn =
    wallet.redeemableFor === "subscription"
      ? "subscription purchases and renewals"
      : "discounts at checkout";

  const fmtDate = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <div className="space-y-5">
      {/* Balance */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-amber-200/70 bg-gradient-to-br from-amber-50 via-orange-50 to-white p-5 dark:border-amber-500/20 dark:from-amber-500/15 dark:via-orange-500/10 dark:to-slate-900"
      >
        <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-amber-300/30 blur-2xl dark:bg-amber-400/10" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-amber-800 dark:text-amber-300">Your balance</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="text-[40px] font-semibold leading-none tracking-tight tabular-nums text-slate-900 dark:text-white">
                {wallet.balance.toLocaleString("en-IN")}
              </span>
              <span className="text-[15px] font-medium text-slate-600 dark:text-slate-300">coins</span>
            </p>
            <p className="mt-2 text-[14px] text-slate-700 dark:text-slate-300">
              Worth <span className="font-semibold text-slate-900 dark:text-white">₹{wallet.balanceValue.toLocaleString("en-IN")}</span>
            </p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/30">
            <Coins className="h-7 w-7" />
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-white/80 px-2.5 py-1 text-[12px] font-medium text-slate-700 ring-1 ring-amber-200/70 dark:bg-slate-900/60 dark:text-slate-200 dark:ring-amber-500/20">
            {wallet.config.coinsPerRupee} coins = ₹1
          </span>
          <span className="rounded-full bg-white/80 px-2.5 py-1 text-[12px] font-medium text-slate-700 ring-1 ring-amber-200/70 dark:bg-slate-900/60 dark:text-slate-200 dark:ring-amber-500/20">
            Up to {wallet.config.maxDiscountPercent}% off each payment
          </span>
        </div>
      </motion.div>

      {wallet.isFrozen && (
        <div className="flex items-start gap-3 rounded-2xl bg-rose-50 p-4 dark:bg-rose-500/10">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="text-[14px] font-semibold text-rose-700 dark:text-rose-300">
              This wallet is on hold
            </p>
            <p className="text-[12.5px] text-rose-600/90 dark:text-rose-300/80">
              {wallet.freezeReason} — you can still earn coins, but redeeming is
              paused. Please contact support.
            </p>
          </div>
        </div>
      )}

      {wallet.expiringSoon > 0 && (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 dark:bg-amber-500/10">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="text-[13.5px] text-amber-900 dark:text-amber-200">
            <span className="font-semibold">{wallet.expiringSoon.toLocaleString("en-IN")} coins</span> expire on{" "}
            {new Date(wallet.nextExpiryDate).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
            . Use them before they lapse.
          </p>
        </div>
      )}

      {/* Lifetime aggregates */}
      <div className="grid grid-cols-4 divide-x divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        <StatTile icon={TrendingUp} label="Earned" value={wallet.totalEarned} tone="emerald" />
        <StatTile icon={TrendingDown} label="Used" value={wallet.totalUsed} tone="blue" />
        <StatTile icon={Clock} label="Expired" value={wallet.totalExpired} tone="amber" />
        <StatTile icon={RotateCcw} label="Refunded" value={wallet.totalRefunded} tone="slate" />
      </div>

      {/* How coins work */}
      <section>
        <h3 className="mb-2 text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">How coins work</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {[
            { icon: Gift, tone: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400", title: "Earn", text: "Get coins for referrals, your first order and rewards." },
            { icon: ShoppingBag, tone: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400", title: "Use", text: `Apply them for ${spendOn}, up to ${wallet.config.maxDiscountPercent}% of each payment.` },
            { icon: Ban, tone: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300", title: "Keep in mind", text: "Coins can't be withdrawn as cash, sent to a bank or given to another user." },
          ].map(({ icon: Icon, tone, title, text }) => (
            <div key={title} className="flex items-start gap-3 py-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0">
                <p className="text-[14.5px] font-medium text-slate-900 dark:text-white">{title}</p>
                <p className="text-[13px] text-slate-500 dark:text-slate-400">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Ledger */}
      <section>
        <h3 className="mb-1 text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">Coin history</h3>

        {entries.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl bg-slate-50 px-5 py-10 text-center dark:bg-slate-900">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm dark:bg-slate-800">
              <Coins className="h-6 w-6 text-amber-500" />
            </div>
            <p className="mt-3 text-[14.5px] font-medium text-slate-900 dark:text-white">No coin activity yet</p>
            <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">Coins you earn and use will show up here.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((entry) => {
              const style = TYPE_STYLES[entry.type] || TYPE_STYLES.DEBIT;
              const Icon = style.icon;
              return (
                <div key={entry._id} className="flex items-start gap-3 py-3.5">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${style.bg}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium text-slate-900 dark:text-white">
                      {SOURCE_LABELS[entry.source] || entry.source}
                    </p>
                    {entry.description && (
                      <p className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">{entry.description}</p>
                    )}
                    <p className="mt-0.5 truncate text-[11.5px] text-slate-400">
                      {fmtDate(entry.createdAt)}{entry.transactionId ? ` · ${entry.transactionId}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-[15px] font-semibold tabular-nums ${style.cls}`}>
                      {style.sign}
                      {entry.coins.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11.5px] text-slate-400">₹{entry.monetaryValue}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {page < pages && (
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-[14px] font-medium text-slate-900 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
          >
            {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
            Load more
          </button>
        )}
      </section>
    </div>
  );
};

export default CoinWalletPanel;
