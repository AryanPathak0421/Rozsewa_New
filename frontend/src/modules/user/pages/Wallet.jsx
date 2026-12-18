import { useState, useEffect } from "react";
import { useScrollLock } from "@/lib/scrollLock";
import LoadError from "@/components/LoadError";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Wallet,
  TrendingUp,
  Download,
  IndianRupee,
  History,
  Gift,
  Plus,
  X,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import WelfareFundCard from "@/modules/user/components/WelfareFundCard";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import PageHeader from "@/modules/user/components/PageHeader";

const defaultTransactions = [
  {
    id: "TXN-001",
    type: "Cashback",
    title: "Referral Bonus",
    amount: 100,
    date: new Date(Date.now() - 86400000 * 2).toISOString(),
    status: "credited",
  },
  {
    id: "TXN-002",
    type: "Payment",
    title: "AC Repair Payment",
    amount: -499,
    date: new Date(Date.now() - 86400000 * 5).toISOString(),
    status: "debited",
  },
  {
    id: "TXN-003",
    type: "Refund",
    title: "Cancelled Booking",
    amount: 250,
    date: new Date(Date.now() - 86400000 * 10).toISOString(),
    status: "credited",
  },
];

// RozSewa's own wallet rules (see CustomerWalletService and the booking flow).
const WALLET_FAQS = [
  {
    q: "What is the RozSewa Wallet?",
    a: "Money you add, plus any amount RozSewa credits to you, kept in your account so you can pay for bookings with it.",
  },
  {
    q: "How do I add money?",
    a: "Tap Add money, enter an amount and pay securely by UPI or card. Your balance updates as soon as the payment is confirmed.",
  },
  {
    q: "How do I pay for a booking with my wallet?",
    a: "At checkout, tick \"Use ₹… from your wallet\". It pays the bill except the travel charge, which is settled after the professional's distance is known.",
  },
  {
    q: "What happens if I cancel a booking I paid with my wallet?",
    a: "The wallet amount used for that booking goes back to your wallet automatically.",
  },
  {
    q: "Can I withdraw or transfer my wallet balance?",
    a: "No. Wallet money cannot be sent to a bank or another account — use it to pay when you book a service.",
  },
  {
    q: "What are Total earned and Total spent?",
    a: "Everything ever added to your wallet, and everything ever paid from it, over your whole wallet history.",
  },
  {
    q: "What is the RozSewa Welfare Fund?",
    a: "A voluntary contribution you can make from your wallet towards Anna Seva and Jeev Seva.",
  },
];

const loadRazorpay = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

const WalletPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [showAddMoney, setShowAddMoney] = useState(false);
  const [addAmount, setAddAmount] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [viewAll, setViewAll] = useState(false);
  const [activityTab, setActivityTab] = useState("all"); // all | added | spent
  const [currentPage, setCurrentPage] = useState(1);
  // A statement grows for the life of the account, so it arrives one page at
  // a time and the figures that describe all of it come from the server.
  const [transactionsTotal, setTransactionsTotal] = useState(0);
  const [totals, setTotals] = useState({ totalEarned: 0, totalSpent: 0 });
  const itemsPerPage = 8;

  useScrollLock(showAddMoney);
  const [isLoading, setIsLoading] = useState(true);

  const [loadFailed, setLoadFailed] = useState(false);
  // Nothing has loaded yet, so there is no figure to show.
  const unknown = loadFailed && transactions.length === 0;

  const fetchWalletData = async (page = 1) => {
    try {
      const { data } = await API.get("/wallet", { params: { page, limit: itemsPerPage } });
      setBalance(data.balance);
      setTransactions(data.transactions);
      setTotals({ totalEarned: data.totalEarned || 0, totalSpent: data.totalSpent || 0 });
      setTransactionsTotal(data.transactionsTotal ?? data.transactions.length);
      setLoadFailed(false);
    } catch (err) {
      console.error("Failed to fetch wallet data", err);
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWalletData(currentPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage]);

  // Lifetime figures over the whole statement. Adding up the page would make
  // them describe only the most recent handful of transactions.
  const { totalEarned, totalSpent } = totals;

  // Already one page from the server; the collapsed view just shows less of it.
  const displayTransactions = viewAll ? transactions : transactions.slice(0, 4);
  const totalPages = Math.ceil(transactionsTotal / itemsPerPage);

  const handleAddMoney = async (e) => {
    e.preventDefault();
    const amount = parseFloat(addAmount);
    if (!amount || amount <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount.",
        variant: "destructive",
      });
      return;
    }
    setIsProcessing(true);

    try {
      const res = await loadRazorpay();
      if (!res) {
        toast({
          title: "Razorpay SDK failed to load. Are you online?",
          variant: "destructive",
        });
        setIsProcessing(false);
        return;
      }

      // 1. Create Order on Backend
      const { data: order } = await API.post("/payment/order", {
        amount: amount,
        currency: "INR",
        purpose: "wallet",
      });

      // 2. Open Razorpay Checkout
      const options = {
        key: order.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: order.amount,
        currency: order.currency,
        name: "RozSewa",
        description: `Add money to Wallet`,
        order_id: order.id,
        handler: async (response) => {
          try {
            // 3. Verify Payment and Add Money Securely
            // The amount is not sent: the server credits what the order it
            // raised was actually paid for. Anything named here would be a
            // balance chosen by the browser.
            const { data: verification } = await API.post(
              "/payment/verify-user-wallet",
              response,
            );

            if (verification.success) {
              toast({
                title: "Money Added! 🎉",
                description: `₹${amount} successfully added to your wallet.`,
              });
              setAddAmount("");
              setShowAddMoney(false);
              fetchWalletData(currentPage); // Refresh balance
            }
          } catch (err) {
            toast({
              title: "Payment Verification Failed",
              variant: "destructive",
            });
          } finally {
            setIsProcessing(false);
          }
        },
        prefill: {
          name: "User",
        },
        theme: {
          color: "#2563eb", // blue-600 to match wallet theme
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
          },
        },
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.open();
    } catch (err) {
      toast({
        title: "Failed to initiate payment",
        description: err.message,
        variant: "destructive",
      });
      setIsProcessing(false);
    }
  };

  const predefinedAmounts = [500, 1000, 2000, 5000];

  // Activity tabs work on the page in hand (the statement comes a page at a time).
  const shownTransactions = activityTab === "all"
    ? displayTransactions
    : displayTransactions.filter((t) => (activityTab === "added" ? t.type === "credit" : t.type !== "credit"));

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-20 md:pb-0 relative">
      <PageHeader title="RozSewa Wallet" back="/profile" />
      <main className="mx-auto max-w-2xl px-4 pb-8 pt-1">

        {/* Balance card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-700 via-violet-800 to-indigo-950 p-5 text-white"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage: "radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1.4px)",
              backgroundSize: "12px 12px",
              WebkitMaskImage: "radial-gradient(120% 90% at 100% 0%, black 25%, transparent 70%)",
              maskImage: "radial-gradient(120% 90% at 100% 0%, black 25%, transparent 70%)",
            }}
          />
          <div className="relative flex items-center gap-2 text-[13px] font-medium text-white/90">
            <Wallet className="h-4 w-4" /> RozSewa Wallet
          </div>
          <div className="relative mt-10 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-white/70">BALANCE</p>
              <p className="text-[32px] font-semibold leading-none tracking-tight">
                {unknown ? "—" : `₹${Math.max(0, balance).toLocaleString("en-IN")}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  toast({
                    title: "Notice",
                    description: "Wallet money cannot be sent to a bank. Use it to pay when you book a service.",
                  })
                }
                className="rounded-lg bg-white/15 px-3 py-2 text-[13px] font-semibold text-white hover:bg-white/25"
              >
                Transfer
              </button>
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={() => setShowAddMoney(true)}
                className="rounded-lg bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-900 hover:bg-violet-50"
              >
                Add money
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Lifetime totals */}
        <div className="mt-3 grid grid-cols-2 gap-3">
          {[
            { label: "Total earned", value: totalEarned, Icon: TrendingUp, tint: "text-emerald-600 dark:text-emerald-400" },
            { label: "Total spent", value: totalSpent, Icon: IndianRupee, tint: "text-rose-600 dark:text-rose-400" },
          ].map(({ label, value, Icon, tint }) => (
            <div key={label} className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <Icon className={`h-5 w-5 ${tint}`} strokeWidth={1.75} />
              <p className="mt-3 text-[13px] text-slate-600 dark:text-slate-400">{label}</p>
              <p className="text-[16px] font-semibold text-slate-900 dark:text-white">
                {unknown ? "—" : `₹${value.toLocaleString("en-IN")}`}
              </p>
            </div>
          ))}
        </div>

        {/* The same fund partners contribute to, offered here from the
            customer side. Placed under the balance because that is what it
            spends from. */}
        <div className="mt-4">
          <WelfareFundCard
            walletBalance={balance}
            onContributed={() => fetchWalletData(currentPage)}
          />
        </div>

        <div className="-mx-4 my-5 h-2 bg-slate-100 dark:bg-slate-900" />

        {/* Wallet activity */}
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">Wallet activity</h2>
            {transactions.length > 4 && (
              <button
                onClick={() => {
                  if (viewAll) {
                    setViewAll(false);
                    setCurrentPage(1);
                  } else {
                    setViewAll(true);
                  }
                }}
                className="text-[13px] font-semibold text-violet-700 dark:text-violet-300"
              >
                {viewAll ? "Show less" : "View all"}
              </button>
            )}
          </div>

          <div className="mt-3 flex gap-2">
            {[
              { id: "all", label: "All" },
              { id: "added", label: "Added" },
              { id: "spent", label: "Spent" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActivityTab(t.id)}
                className={`rounded-lg border px-3.5 py-1.5 text-[13px] font-medium ${activityTab === t.id ? "border-slate-900 bg-slate-50 text-slate-900 dark:border-white dark:bg-slate-900 dark:text-white" : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400"}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="mt-2">
            {unknown ? (
              <div className="pt-3"><LoadError what="your wallet" onRetry={() => fetchWalletData(currentPage)} /></div>
            ) : shownTransactions.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-slate-500 dark:text-slate-400">No transactions yet</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {shownTransactions.map((txn) => (
                  <li key={txn._id} className="flex items-center gap-3 py-3.5">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${txn.type === "credit" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10" : "bg-rose-50 text-rose-600 dark:bg-rose-500/10"}`}>
                      {txn.type === "credit" ? <TrendingUp className="h-4 w-4" /> : <IndianRupee className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-slate-900 dark:text-white">{txn.title}</p>
                      <p className="text-[12px] text-slate-500 dark:text-slate-400">
                        {new Date(txn.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                        {" · "}{txn._id.slice(-6).toUpperCase()}
                      </p>
                    </div>
                    <p className={`shrink-0 text-[14px] font-semibold tabular-nums ${txn.type === "credit" ? "text-emerald-600" : "text-slate-900 dark:text-white"}`}>
                      {txn.type === "credit" ? "+" : "−"}₹{Math.abs(txn.amount).toLocaleString("en-IN")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Pagination */}
          {viewAll && totalPages > 1 && (
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-40 dark:border-slate-700"
              >
                Previous
              </button>
              <span className="text-[13px] text-slate-500">Page {currentPage} of {totalPages}</span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-40 dark:border-slate-700"
              >
                Next
              </button>
            </div>
          )}
        </section>

        <div className="-mx-4 my-5 h-2 bg-slate-100 dark:bg-slate-900" />

        {/* FAQs — RozSewa's own wallet rules */}
        <section>
          <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">Frequently asked questions</h2>
          <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
            {WALLET_FAQS.map(({ q, a }) => (
              <details key={q} className="group py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[14px] font-medium text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">{a}</p>
              </details>
            ))}
            <button
              type="button"
              onClick={() => navigate("/help-support")}
              className="flex w-full items-center justify-between py-3.5 text-left text-[14px] font-medium text-slate-900 dark:text-white"
            >
              Need more help with your wallet?
              <ChevronRight className="h-4 w-4 text-slate-500" />
            </button>
          </div>
        </section>
      </main>

      {/* Add Money Modal */}
      <AnimatePresence>
        {showAddMoney && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-foreground/60 backdrop-blur-sm sm:items-center p-4"
          >
            <motion.div
              initial={{ y: "100%", scale: 1 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="w-full max-w-sm rounded-[32px] bg-card p-6 shadow-2xl border border-border overflow-hidden relative"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-semibold text-foreground tracking-tight">
                  Add Money
                </h3>
                <button
                  onClick={() => setShowAddMoney(false)}
                  className="rounded-full bg-muted p-2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleAddMoney} className="space-y-6">
                <div>
                  <label className="text-[10px] font-semibold text-muted-foreground block mb-2 px-1">
                    Enter Amount
                  </label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-semibold text-muted-foreground">
                      ₹
                    </div>
                    <input
                      type="number"
                      min="1"
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e") e.preventDefault();
                      }}
                      value={addAmount}
                      onChange={(e) => setAddAmount(e.target.value)}
                      disabled={isProcessing}
                      placeholder="0"
                      autoFocus
                      className="w-full rounded-2xl border-2 border-border bg-background py-4 pl-10 pr-4 text-3xl font-semibold text-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 transition-all placeholder:text-muted-foreground/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {predefinedAmounts.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setAddAmount(amt.toString())}
                      className="rounded-xl border border-border bg-muted/50 py-2.5 text-xs font-bold text-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/50 transition-all font-mono"
                    >
                      +₹{amt}
                    </button>
                  ))}
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  disabled={isProcessing || !addAmount}
                  className="group relative flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 py-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 disabled:opacity-50 transition-all overflow-hidden"
                >
                  {isProcessing ? (
                    <span className="flex items-center gap-2">
                      <div className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />{" "}
                      Processing...
                    </span>
                  ) : (
                    <>
                      Proceed to Pay
                      <div className="absolute inset-0 bg-white/20 -translate-x-full group-hover:animate-[shimmer_1.5s_infinite] skew-x-12" />
                    </>
                  )}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav />
    </div>
  );
};

export default WalletPage;
