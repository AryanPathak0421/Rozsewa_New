import LeadReadinessBanner from "@/modules/provider/components/LeadReadinessBanner";
import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { MapPin, Calendar, Clock, Unlock, RefreshCcw, AlertTriangle, FileText, Phone, Wallet, CheckCircle2, Loader2, Paperclip, X, Inbox } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import { requestWhen } from "@/lib/bookingText";
import { useScrollLock } from "@/lib/scrollLock";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";
import ProviderBottomNav from "@/modules/provider/components/ProviderBottomNav";
import ProviderTopNav from "@/modules/provider/components/ProviderTopNav";

// Booking times offered when turning a lead into a booking (hh:mm AM/PM,
// the format the Bookings screens read), 6 AM to 11 PM.
const BOOKING_TIMES = Array.from({ length: 18 }, (_, i) => {
  const h = i + 6;
  return `${String(h % 12 || 12).padStart(2, "0")}:00 ${h < 12 ? "AM" : "PM"}`;
});
const todayLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const BTN = "flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY = `${BTN} bg-blue-600 text-white hover:bg-blue-700`;
const OUTLINE = `${BTN} border border-slate-200 text-slate-900 hover:bg-slate-50 dark:border-white/15 dark:text-white dark:hover:bg-white/5`;
const FIELD = "mt-1 h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-[15px] text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-white/15 dark:bg-white/[0.04] dark:text-white";
const inr = (n) => `₹${(Number(n) || 0).toLocaleString("en-IN")}`;

// How a lead stands, said only when there is something to say.
const CLOSED_AS = {
  expired: "Expired",
  closed: "Closed",
  cancelled: "Cancelled by the customer",
  disputed: "On hold",
  refunded: "Refunded",
};
const CLAIM = {
  pending: ["Your refund claim is being checked", "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"],
  approved: ["Your refund claim was approved", "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200"],
  rejected: ["Your refund claim was not approved", "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200"],
};
// No new booking or claim on these (the server refuses them too).
const isShut = (lead) => ["cancelled", "closed", "disputed", "refunded"].includes(lead.status);

const ago = (d) => {
  const min = Math.max(0, Math.floor((Date.now() - new Date(d)) / 60000));
  if (min < 60) return min < 2 ? "Just now" : `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)}h ago`;
  if (min < 2880) return "Yesterday";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

// ─── Time left ────────────────────────────────────────────────────────────────
const ExpiryCountdown = ({ expiry }) => {
  const [timeLeft, setTimeLeft] = useState(Math.max(0, new Date(expiry) - Date.now()));

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = Math.max(0, new Date(expiry) - Date.now());
      setTimeLeft(remaining);
      if (remaining === 0) clearInterval(timer);
    }, 10000);
    return () => clearInterval(timer);
  }, [expiry]);

  const h = Math.floor(timeLeft / 3600000);
  const m = Math.floor((timeLeft % 3600000) / 60000);
  const urgent = timeLeft < 2 * 3600000;
  return (
    <span className={`flex shrink-0 items-center gap-1 text-[13px] font-medium ${urgent ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400"}`}>
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      {timeLeft === 0 ? "Expired" : h > 0 ? `${h}h ${m}m left` : `${m}m left`}
    </span>
  );
};

// ─── Meeting OTP ──────────────────────────────────────────────────────────────
// The customer sees a 4-digit code in My Leads and gives it to the partner when
// they meet. Typing it here confirms the meeting.
const MeetOtpBox = ({ leadId, onVerified }) => {
  const { toast } = useToast();
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);

  const verify = async (e) => {
    e.preventDefault();
    if (sending.current) return;
    if (!/^\d{4}$/.test(otp)) { setError("Enter the 4-digit OTP the customer gives you."); return; }
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await API.post(`/leads/${leadId}/verify-otp`, { otp });
      toast({ title: "Meeting confirmed", description: "The customer has been told you met." });
      onVerified?.();
    } catch (err) {
      setError(err.response?.data?.message || "Could not verify the OTP. Please try again.");
      setOtp("");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <form onSubmit={verify} className="mt-3 border-t border-slate-100 pt-3 dark:border-white/[0.07]" data-meet-otp>
      <p className="text-[14px] font-semibold text-slate-900 dark:text-white">Met the customer?</p>
      <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">Ask for the 4-digit code in their My Leads and enter it here.</p>
      <div className="mt-2 flex gap-2">
        <input
          value={otp}
          onChange={(e) => { setOtp(e.target.value.replace(/\D/g, "").slice(0, 4)); setError(""); }}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          placeholder="• • • •"
          aria-label="Customer OTP"
          className={`${FIELD} mt-0 text-center text-[17px] font-semibold tracking-[0.3em]`}
        />
        <button type="submit" disabled={busy || otp.length !== 4} className={`${PRIMARY} shrink-0`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
        </button>
      </div>
      {error && <p className="mt-1.5 text-[13px] font-medium text-red-600 dark:text-red-400" role="alert">{error}</p>}
    </form>
  );
};

// ─── Lead Card ────────────────────────────────────────────────────────────────
const LeadCard = ({ lead, onUnlock, onDispute, onBook, onRefresh }) => {
  const isUnlocked = lead.isUnlocked;
  const isOpen = ["available", "partially_unlocked"].includes(lead.status);
  const title = lead.requirementTitle || lead.requirementForm?.description?.slice(0, 80) || lead.service || "Service request";
  const text = lead.requirementDesc || lead.requirementForm?.description || "";
  const day = lead.preferredDate || lead.requirementForm?.preferredDate;
  const time = lead.preferredTime || lead.requirementForm?.preferredTime;
  const place = [lead.locationDetail?.area, lead.locationDetail?.city].filter(Boolean).join(", ");
  const fullAddress = ["houseNo", "apartment", "street", "landmark", "area", "city", "state", "pincode"]
    .map((k) => lead.locationDetail?.[k]).filter(Boolean).join(", ") || lead.requirementForm?.address;
  const answers = isUnlocked ? (lead.dynamicAnswers || []).filter((a) => a.value !== null && a.value !== "" && a.value !== undefined) : [];
  const taken = lead.unlockedProviders?.length || 0;
  const [lng, lat] = lead.location?.coordinates || [];
  const claim = CLAIM[lead.myDispute];
  // Another partner's claim or refund is not this partner's: just closed here.
  const closedAs = CLOSED_AS[["disputed", "refunded"].includes(lead.status) && !lead.myDispute ? "closed" : lead.status];
  const working = isUnlocked && !lead.myDispute && !isShut(lead);

  const openMap = () => {
    // Use platform-appropriate map link to avoid WebView "Not Available" errors
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    window.open(isIOS
      ? `maps://maps.apple.com/?q=${lat},${lng}&label=${encodeURIComponent(title)}`
      : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`, "_blank");
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-white/10 dark:bg-white/[0.04]" data-lead={lead._id}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[13px] text-slate-500 dark:text-slate-400">
          {[lead.categoryId?.name, lead.createdAt && ago(lead.createdAt)].filter(Boolean).join(" · ")}
        </p>
        {isOpen && lead.expiry && !isUnlocked
          ? <ExpiryCountdown expiry={lead.expiry} />
          : closedAs && <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[12px] font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">{closedAs}</span>}
      </div>

      <h3 className="mt-1.5 text-[16px] font-semibold leading-snug text-slate-900 dark:text-white">{title}</h3>
      {text && text !== title && <p className={`mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300 ${isUnlocked ? "" : "line-clamp-3"}`}>{text}</p>}

      <div className="mt-2.5 space-y-1.5 text-[13.5px] text-slate-600 dark:text-slate-300">
        {!isUnlocked && (place || lead.distance) && (
          <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> {[place, lead.distance].filter(Boolean).join(" · ")}</p>
        )}
        {day && (
          <p className="flex items-start gap-2"><Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> {requestWhen(day, time)}</p>
        )}
        {!isUnlocked && isOpen && lead.attachments?.length > 0 && (
          <p className="flex items-start gap-2"><Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" /> {lead.attachments.length} {lead.attachments.length === 1 ? "photo or file" : "photos or files"}, open after unlocking</p>
        )}
      </div>

      {isUnlocked && (
        <>
          {answers.length > 0 && (
            <dl className="mt-3 divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/[0.07] dark:border-white/[0.07]">
              {answers.map((a) => (
                <div key={a.fieldId} className="flex justify-between gap-4 py-2 text-[13.5px]">
                  <dt className="text-slate-500 dark:text-slate-400">{a.label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-slate-900 dark:text-white">{Array.isArray(a.value) ? a.value.join(", ") : typeof a.value === "boolean" ? (a.value ? "Yes" : "No") : String(a.value)}</dd>
                </div>
              ))}
            </dl>
          )}
          {lead.attachments?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {lead.attachments.map((f, i) => (
                <a key={f.id || i} href={f.url} target="_blank" rel="noreferrer" aria-label={`Open ${f.fileName || `file ${i + 1}`}`}
                  className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-300">
                  {String(f.mimeType).startsWith("image") ? <img src={f.thumbnail || f.url} alt="" className="h-full w-full object-cover" /> : <FileText className="h-6 w-6" />}
                </a>
              ))}
            </div>
          )}

          <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-white/[0.05]" data-lead-contact>
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white">{lead.customer?.name || "Customer"}</p>
            {lead.customer?.mobile && <p className="mt-0.5 text-[13.5px] text-slate-600 dark:text-slate-300">{lead.customer.mobile}</p>}
            {lead.customer?.email && <a href={`mailto:${lead.customer.email}`} className="mt-0.5 block break-all text-[13.5px] text-slate-600 underline-offset-2 hover:underline dark:text-slate-300">{lead.customer.email}</a>}
            {fullAddress && <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">{fullAddress}</p>}
            <div className="mt-3 flex gap-2">
              {lead.customer?.mobile && <a href={`tel:${lead.customer.mobile}`} className={`${working && !lead.myBooking ? PRIMARY : OUTLINE} flex-1`}><Phone className="h-4 w-4" /> Call</a>}
              {(lat || lng) ? <button type="button" onClick={openMap} className={`${OUTLINE} flex-1`}><MapPin className="h-4 w-4" /> Map</button> : null}
            </div>
          </div>

          {claim && <p className={`mt-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium ${claim[1]}`} data-lead-claim={lead.myDispute}>{claim[0]}</p>}

          {/* Booking: the work agreed with the customer becomes a normal booking
              (both Bookings tabs, OTP start/finish, cash after service). */}
          {(working || lead.myBooking) && (
            <div className="mt-3" data-lead-booking>
              {lead.myBooking ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/15">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-emerald-800 dark:text-emerald-200"><CheckCircle2 className="h-4 w-4 shrink-0" /> Booking made</p>
                    <p className="mt-0.5 text-[13px] text-emerald-900/80 dark:text-emerald-100/80">{requestWhen(lead.myBooking.bookingDate, lead.myBooking.bookingTime)} · {inr(lead.myBooking.totalAmount)}</p>
                  </div>
                  <Link to="/provider/bookings" className={PRIMARY}>View</Link>
                </div>
              ) : (
                <button type="button" onClick={() => onBook(lead)} className={`${OUTLINE} w-full`}><Calendar className="h-4 w-4" /> Create booking</button>
              )}
            </div>
          )}

          {/* Confirm the meeting with the customer's OTP. */}
          {lead.myMeetVerified ? (
            <p className="mt-3 flex items-center gap-2 text-[13.5px] font-medium text-emerald-700 dark:text-emerald-400" data-meet-verified><CheckCircle2 className="h-4 w-4 shrink-0" /> You met this customer</p>
          ) : working && <MeetOtpBox leadId={lead._id} onVerified={onRefresh} />}

          {working && (
            <button type="button" onClick={() => onDispute(lead._id)} className="mt-2 flex h-10 items-center gap-1.5 text-[13.5px] font-medium text-slate-600 hover:text-red-600 dark:text-slate-300 dark:hover:text-red-400">
              <AlertTriangle className="h-4 w-4" /> Wrong lead? Ask for a refund
            </button>
          )}
        </>
      )}

      {!isUnlocked && isOpen && (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-white/[0.07]">
          <div className="min-w-0">
            <p className="text-[17px] font-semibold text-slate-900 dark:text-white">{Number(lead.leadPrice) > 0 ? inr(lead.leadPrice) : "Free"}</p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              {Number(lead.leadPrice) > 0 ? "" : "Uses 1 free service · "}{taken ? `${taken} of ${lead.maxUnlockLimit} partners took it` : "No one has taken it yet"}
            </p>
          </div>
          <button type="button" onClick={() => onUnlock(lead._id, lead.leadPrice)} className={`${PRIMARY} shrink-0 px-5`}><Unlock className="h-4 w-4" /> Unlock</button>
        </div>
      )}
    </article>
  );
};

/** A question or a small form, from the bottom on a phone. */
const Sheet = ({ title, busy, onClose, children, ...rest }) => (
  <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={() => !busy && onClose()} {...rest}>
    <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
      className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-left dark:bg-slate-900 sm:rounded-3xl">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[18px] font-semibold text-slate-900 dark:text-white">{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"><X className="h-5 w-5" /></button>
      </div>
      {children}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
const VALID_TABS = ["available", "unlocked", "expired"];

const ProviderLeads = () => {
  const { toast } = useToast();
  const { socket } = useSocket();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [leads, setLeads] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [walletBalance, setWalletBalance] = useState(null);
  // Why the list was refused: { text, money } — money when topping up fixes it.
  const [problem, setProblem] = useState(null);
  const [unlockModal, setUnlockModal] = useState(null); // { leadId, price }
  // Create Booking from an unlocked lead: { lead, price, date, time, saving, error }
  const [bookModal, setBookModal] = useState(null);
  const [unlocking, setUnlocking] = useState(false);

  // Derive activeTab and page from URL, with fallback defaults
  const rawTab = searchParams.get("tab");
  const activeTab = VALID_TABS.includes(rawTab) ? rawTab : "available";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1"));

  const setActiveTab = (tab) => {
    setSearchParams((prev) => {
      prev.set("tab", tab);
      prev.set("page", "1");
      return prev;
    });
  };
  const setPage = (p) => {
    const next = typeof p === "function" ? p(page) : p;
    setSearchParams((prev) => {
      prev.set("page", String(next));
      return prev;
    });
  };

  // Dispute
  const [disputingLeadId, setDisputingLeadId] = useState(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeError, setDisputeError] = useState("");
  const [submittingDispute, setSubmittingDispute] = useState(false);
  useScrollLock(!!unlockModal || !!bookModal || !!disputingLeadId);

  const TABS = [
    { id: "available", label: "New" },
    { id: "unlocked", label: "Unlocked" },
    { id: "expired", label: "Expired" },
  ];

  const latest = useRef(0);
  const shownTab = useRef(null);
  const fetchLeadsAndWallet = useCallback(
    async (silent = false) => {
      const asked = ++latest.current;
      if (!silent) setLoading(true);
      else setTabLoading(true);
      // Apart from each other: a refused list still shows the real balance.
      const [leadsRes, walletRes] = await Promise.allSettled([
        API.get(`/leads/nearby?page=${page}&limit=10&tab=${activeTab}`),
        API.get("/wallet"),
      ]);
      if (asked !== latest.current) return; // another tab was opened meanwhile
      if (leadsRes.status === "fulfilled") {
        setLeads(leadsRes.value.data.leads || []);
        setTotalPages(leadsRes.value.data.pages || 1);
        setProblem(null);
      } else {
        const res = leadsRes.reason?.response;
        const money = res?.status === 403 && res.data?.walletBalance !== undefined;
        // A refresh in the background that fails leaves the list as it was.
        if (money || !silent || shownTab.current !== activeTab) {
          setLeads([]);
          setProblem({ money, text: res?.data?.message || "Check your internet and try again." });
        }
      }
      shownTab.current = activeTab;
      if (walletRes.status === "fulfilled") {
        // Recharge money and earnings both pay for a lead, as on the server.
        setWalletBalance(
          Math.max(Number(walletRes.value.data.balance) || 0, 0) +
            Math.max(Number(walletRes.value.data.availableBalance) || 0, 0),
        );
      }
      setLoading(false);
      setTabLoading(false);
    },
    [page, activeTab],
  );

  useEffect(() => {
    // Initial load
    const isInitial = leads.length === 0 && loading;
    fetchLeadsAndWallet(isInitial ? false : true);

    // ── Real-time: socket event when new lead is broadcast ──
    const handleNewLeadSocket = () => {
      fetchLeadsAndWallet(true);
    };

    // ── Fallback: window notification event ──
    const handleNewNotification = (e) => {
      const data = e.detail;
      if (data?.type === "lead") {
        fetchLeadsAndWallet(true);
      }
    };

    // ── Polling: silent refresh every 30 seconds ──
    const pollInterval = setInterval(() => {
      fetchLeadsAndWallet(true);
    }, 30000);

    if (socket) socket.on("NEW_LEAD_REQUEST", handleNewLeadSocket);
    window.addEventListener("NEW_NOTIFICATION", handleNewNotification);

    return () => {
      if (socket) socket.off("NEW_LEAD_REQUEST", handleNewLeadSocket);
      window.removeEventListener("NEW_NOTIFICATION", handleNewNotification);
      clearInterval(pollInterval);
    };
  }, [fetchLeadsAndWallet, socket]);

  const confirmUnlock = (leadId, price) => setUnlockModal({ leadId, price });

  // A lead accepted on the home page that needs a payment lands here with
  // ?unlock=<id>: the unlock window opens for it, once the list has loaded.
  useEffect(() => {
    const wanted = searchParams.get("unlock");
    if (!wanted || loading) return;
    const lead = leads.find((l) => l._id === wanted);
    setSearchParams((prev) => { prev.delete("unlock"); return prev; }, { replace: true });
    if (lead && !lead.isUnlocked) setUnlockModal({ leadId: lead._id, price: lead.leadPrice });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, loading]);

  // Prefilled with what the customer asked for; the partner sets the price.
  const openBooking = (lead) => {
    const today = todayLocal();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(lead.preferredDate || "") && lead.preferredDate >= today ? lead.preferredDate : today;
    const time = BOOKING_TIMES.includes(lead.preferredTime) ? lead.preferredTime : "10:00 AM";
    setBookModal({ lead, price: "", date, time, saving: false, error: "" });
  };

  const handleCreateBooking = async () => {
    if (!bookModal || bookModal.saving) return;
    const price = Number(bookModal.price);
    if (!Number.isFinite(price) || price < 1) {
      setBookModal({ ...bookModal, error: "Enter the price you agreed with the customer." });
      return;
    }
    setBookModal({ ...bookModal, saving: true, error: "" });
    try {
      await API.post(`/leads/${bookModal.lead._id}/booking`, {
        price,
        bookingDate: bookModal.date,
        bookingTime: bookModal.time,
      });
      toast({ title: "Booking created", description: "It's in your Bookings. The customer has been notified." });
      setBookModal(null);
      fetchLeadsAndWallet(true);
    } catch (err) {
      setBookModal((m) => m && { ...m, saving: false, error: err.response?.data?.message || "Couldn't create the booking." });
    }
  };

  const handleUnlock = async () => {
    if (!unlockModal) return;
    setUnlocking(true);
    try {
      const { data } = await API.post(`/leads/${unlockModal.leadId}/unlock`);
      if (data.success) {
        toast({
          title: "Lead Unlocked!",
          description: "Customer contact details are now visible.",
        });
        setUnlockModal(null);
        // It has moved to Unlocked, where the customer's number is.
        setActiveTab("unlocked");
        window.dispatchEvent(new CustomEvent("WALLET_UPDATED"));
      }
    } catch (err) {
      setUnlockModal(null);
      if (err.response?.status === 402 && err.response?.data?.paymentRequired) {
        handleRazorpayCheckout(unlockModal.leadId, err.response.data.leadPrice);
      } else {
        toast({
          title: "Unlock Failed",
          description: err.response?.data?.message || "Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleRazorpayCheckout = async (leadId) => {
    try {
      // The server prices the unlock from the lead itself; no amount is sent.
      const { data: orderData } = await API.post("/payment/order", { purpose: "lead", leadId });
      const options = {
        key: orderData.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: "INR",
        name: "RozSewa",
        description: "Lead Unlock Fee",
        order_id: orderData.id,
        // Who is paying, so the checkout does not ask for it again.
        prefill: { name: user?.ownerName || user?.name, email: user?.email, contact: user?.mobile },
        // When the payment goes through a bank page and this page is not told,
        // the server unlocks the lead there instead.
        callback_url: `${API.defaults.baseURL}/payment/callback`,
        modal: { ondismiss: () => toast({ title: "Payment cancelled", description: "No money was taken." }) },
        handler: async (response) => {
          try {
            const { data } = await API.post("/payment/verify-lead-payment", response);
            toast(data?.unlocked === false
              ? { title: "Lead no longer available", description: data.message }
              : { title: "Payment Successful", description: "Lead unlocked!" });
            if (data?.unlocked === false) fetchLeadsAndWallet();
            else setActiveTab("unlocked");
            window.dispatchEvent(new CustomEvent("WALLET_UPDATED"));
          } catch (err) {
            toast({ title: "Verification Failed", description: err.response?.data?.message || "If money was deducted, the lead is unlocked automatically within a few minutes.", variant: "destructive" });
          }
        },
        theme: { color: "#2563eb" },
      };
      if (window.Razorpay) {
        const rzp = new window.Razorpay(options);
        rzp.on("payment.failed", (r) => toast({ title: "Payment failed", description: `${r.error?.description || "The payment didn't go through."} Nothing was unlocked.`, variant: "destructive" }));
        rzp.open();
      } else {
        toast({ title: "Payment gateway not loaded", variant: "destructive" });
      }
    } catch (err) {
      toast({
        title: "Payment Failed",
        description: err.response?.data?.message || "Try again.",
        variant: "destructive",
      });
    }
  };

  const handleDisputeSubmit = async (e) => {
    e.preventDefault();
    if (!disputeReason.trim()) {
      setDisputeError("Please describe your reason before submitting a claim.");
      toast({
        title: "Say what was wrong",
        description:
          "Please describe why this lead was invalid before submitting.",
        variant: "destructive",
        duration: 4000,
      });
      return;
    }
    setDisputeError("");
    setSubmittingDispute(true);
    try {
      await API.post(`/leads/${disputingLeadId}/dispute`, {
        reason: disputeReason,
      });
      toast({
        title: "Claim sent",
        description: "RozSewa will check it and tell you.",
      });
      setDisputingLeadId(null);
      setDisputeReason("");
      setDisputeError("");
      fetchLeadsAndWallet();
    } catch (err) {
      const errMsg =
        err.response?.data?.message || "Could not submit claim. Try again.";
      setDisputeError(errMsg);
      toast({
        title: "Submission Failed",
        description: errMsg,
        variant: "destructive",
      });
    } finally {
      setSubmittingDispute(false);
    }
  };

  const EMPTY = {
    available: ["No new leads right now", "New requests near you show here. Stay online to get them."],
    unlocked: ["No unlocked leads yet", "Leads you unlock stay here with the customer's number."],
    expired: ["Nothing expired", "Leads nobody took in time show here."],
  };

  return (
    <div className="min-h-[100dvh] bg-background pb-24 md:pb-8">
      <ProviderTopNav />
      <h1 className="sr-only">Leads</h1>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pb-6 pt-3 md:pt-8">
        {/* The refused list says the same thing itself. */}
        {!problem && <LeadReadinessBanner />}

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 pl-4 dark:border-white/10 dark:bg-white/[0.04]">
          <Wallet className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" strokeWidth={1.9} aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[13.5px] text-slate-500 dark:text-slate-400">
            Wallet <span className="ml-1 text-[16px] font-semibold text-slate-900 dark:text-white">{walletBalance === null ? "–" : inr(walletBalance)}</span>
          </p>
          <Link to="/provider/wallet?modal=recharge" className="flex h-10 shrink-0 items-center rounded-xl px-3 text-[14px] font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10">Add money</Link>
          <button type="button" onClick={() => fetchLeadsAndWallet(true)} aria-label="Refresh leads" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10">
            <RefreshCcw className={`h-[18px] w-[18px] ${loading || tabLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div role="tablist" aria-label="Leads" className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-100/70 p-1 dark:border-white/10 dark:bg-white/[0.04]">
          {TABS.map((tab) => (
            <button key={tab.id} role="tab" aria-selected={activeTab === tab.id} onClick={() => activeTab !== tab.id && setActiveTab(tab.id)}
              className={`h-10 rounded-xl text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${activeTab === tab.id ? "bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white" : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"}`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className={`space-y-3 transition-opacity ${tabLoading ? "opacity-60" : ""}`}>
          {loading ? (
            [1, 2].map((i) => <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/[0.06]" />)
          ) : problem ? (
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center dark:border-white/10 dark:bg-white/[0.04]" data-leads-problem>
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">{problem.money ? <Wallet className="h-6 w-6" strokeWidth={1.8} /> : <AlertTriangle className="h-6 w-6" strokeWidth={1.8} />}</span>
              <h2 className="mt-3 text-[16px] font-semibold text-slate-900 dark:text-white">{problem.money ? "Add money to see new leads" : "Leads did not load"}</h2>
              <p className="mt-1 max-w-xs text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">{problem.text}</p>
              {problem.money
                ? <Link to="/provider/wallet?modal=recharge" className={`${PRIMARY} mt-4`}>Add money</Link>
                : <button type="button" onClick={() => fetchLeadsAndWallet(false)} className={`${PRIMARY} mt-4`}>Try again</button>}
            </div>
          ) : leads.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 px-6 py-10 text-center dark:border-white/15">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"><Inbox className="h-6 w-6" strokeWidth={1.8} /></span>
              <h2 className="mt-3 text-[16px] font-semibold text-slate-900 dark:text-white">{EMPTY[activeTab][0]}</h2>
              <p className="mt-1 max-w-xs text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">{EMPTY[activeTab][1]}</p>
            </div>
          ) : (
            leads.map((lead) => (
              <LeadCard
                key={lead._id}
                lead={lead}
                onUnlock={confirmUnlock}
                onBook={openBooking}
                onDispute={setDisputingLeadId}
                onRefresh={() => fetchLeadsAndWallet(true)}
              />
            ))
          )}
        </div>

        {totalPages > 1 && !problem && (
          <div className="flex items-center justify-between gap-3">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={OUTLINE}>Previous</button>
            <span className="text-[13.5px] text-slate-500 dark:text-slate-400">Page {page} of {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className={OUTLINE}>Next</button>
          </div>
        )}
        {activeTab === "available" && leads.length > 0 && !problem && (
          <p className="px-1 text-center text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">The customer's name, number and address open after you unlock. RozSewa takes no commission on leads.</p>
        )}
      </main>

      {unlockModal && (
        <Sheet title="Unlock this lead?" busy={unlocking} onClose={() => setUnlockModal(null)}>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
            {Number(unlockModal.price) > 0
              ? <>You pay <strong className="font-semibold text-slate-900 dark:text-white">{inr(unlockModal.price)}</strong> from your wallet, or 1 credit if you have a lead plan.</>
              : <>This uses <strong className="font-semibold text-slate-900 dark:text-white">1 of your free services</strong>.</>}
            {" "}You then see the customer's name, number and address.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setUnlockModal(null)} disabled={unlocking} className={OUTLINE}>Not now</button>
            <button type="button" onClick={handleUnlock} disabled={unlocking} className={PRIMARY}>{unlocking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />} {unlocking ? "Unlocking" : "Unlock"}</button>
          </div>
        </Sheet>
      )}

      {bookModal && (
        <Sheet title="Create booking" busy={bookModal.saving} onClose={() => setBookModal(null)} data-lead-booking-modal>
          <p className="mt-1 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">{bookModal.lead.requirementTitle || "This request"}, at the price and time you agreed with the customer.</p>
          <label className="mt-4 block text-[13.5px] text-slate-600 dark:text-slate-300">Agreed price (₹)
            <input
              type="text" inputMode="numeric" value={bookModal.price}
              onChange={(e) => setBookModal({ ...bookModal, price: e.target.value.replace(/[^\d]/g, "").slice(0, 6), error: "" })}
              placeholder="e.g. 800" className={FIELD}
            />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block min-w-0 text-[13.5px] text-slate-600 dark:text-slate-300">Date
              <input type="date" value={bookModal.date} min={todayLocal()} onChange={(e) => setBookModal({ ...bookModal, date: e.target.value, error: "" })} className={`${FIELD} dark:[color-scheme:dark]`} />
            </label>
            <label className="block min-w-0 text-[13.5px] text-slate-600 dark:text-slate-300">Time
              <select value={bookModal.time} onChange={(e) => setBookModal({ ...bookModal, time: e.target.value, error: "" })} className={`${FIELD} dark:bg-slate-900`}>
                {BOOKING_TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">The customer pays you after the work. No commission, as you already unlocked this lead.</p>
          {bookModal.error && <p className="mt-2 text-[13.5px] font-medium text-red-600 dark:text-red-400" role="alert">{bookModal.error}</p>}
          <button type="button" onClick={handleCreateBooking} disabled={bookModal.saving} className={`${PRIMARY} mt-4 w-full`}>{bookModal.saving && <Loader2 className="h-4 w-4 animate-spin" />} {bookModal.saving ? "Creating" : "Create booking"}</button>
        </Sheet>
      )}

      {disputingLeadId && (
        <Sheet title="Ask for a refund" busy={submittingDispute} onClose={() => { setDisputingLeadId(null); setDisputeError(""); }}>
          <form onSubmit={handleDisputeSubmit}>
            <label className="mt-1 block text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">Tell us what was wrong with this lead. False claims may restrict your account.
              <textarea
                rows={4} value={disputeReason}
                onChange={(e) => { setDisputeReason(e.target.value); if (e.target.value.trim()) setDisputeError(""); }}
                placeholder="e.g. The phone number was wrong."
                className={`${FIELD} mt-3 h-auto resize-none py-3 ${disputeError ? "border-red-500" : ""}`}
              />
            </label>
            {disputeError && <p className="mt-2 text-[13.5px] font-medium text-red-600 dark:text-red-400" role="alert">{disputeError}</p>}
            <button type="submit" disabled={submittingDispute} className={`${PRIMARY} mt-4 w-full`}>{submittingDispute && <Loader2 className="h-4 w-4 animate-spin" />} {submittingDispute ? "Sending" : "Send claim"}</button>
          </form>
        </Sheet>
      )}

      <ProviderBottomNav />
    </div>
  );
};

export default ProviderLeads;
