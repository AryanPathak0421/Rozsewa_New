import { useState, useEffect } from "react";
import { useScrollLock } from "@/lib/scrollLock";
import LoadError from "@/components/LoadError";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Clock, MapPin, RotateCcw, ChevronRight, CalendarDays, Package, Receipt, Info, Star, X, Download, AlertTriangle, Calendar, MessageCircle } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import PageHeader from "@/modules/user/components/PageHeader";
import BottomNav from "@/modules/user/components/BottomNav";
import { useToast } from "@/components/ui/use-toast";
import { rebookCheckout } from "@/lib/rebook";
import API from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import ChatModal from "@/components/ChatModal";

const demoBookings = [
  { id: "ROJ-A1B2C3", service: "AC Repair & Gas Refill", provider: "CoolTech Services", date: "2026-03-08", time: "10:00 AM", total: 1598, status: "completed", rating: 5, address: "Home - Phase 2, Lucknow" },
  { id: "ROJ-D4E5F6", service: "Men's Haircut + Beard", provider: "Royal Men's Salon", date: "2026-03-25", time: "04:00 PM", total: 350, status: "confirmed", rating: 0, address: "Office - BBD, Lucknow" },
  { id: "ROJ-G7H8I9", service: "Plumbing - Tap Fix", provider: "Quick Fix Plumbers", date: "2026-03-01", time: "11:00 AM", total: 250, status: "cancelled", rating: 0, address: "Other - Station Road" },
];

/**
 * The short reference a booking is known by everywhere else — the provider's
 * dashboard, live tracking, the admin screens and the confirmation toast all
 * show the last six characters. This screen used to print the whole database
 * id, so a customer reading their reference out to support was quoting
 * something nobody else could see.
 */
const bookingRef = (id) => (id || "").toString().slice(-6).toUpperCase();

const statusColors = {
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  cancelled: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
  active: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  confirmed: "bg-primary/10 text-primary dark:bg-primary/20",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  provider_countered: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  on_the_way: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400",
  started: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400",
};

// Who cancelled a booking, as the customer reads it.
const cancelledByLabel = (by) => ({
  provider: 'Cancelled by Partner',
  user: 'Cancelled by you',
  admin: 'Cancelled by RozSewa',
  system: 'Cancelled automatically',
}[by] || 'Cancelled');

const ServiceHistory = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [bookings, setBookings] = useState([]);
  // The list is a page; this is how many there are. Sent as a header because
  // several screens call this endpoint and expect a bare array back.
  const [totalBookings, setTotalBookings] = useState(null);
  const [filter, setFilter] = useState("all");
  // Insta Work jobs are a separate record from bookings; they are listed here too.
  const [instaJobs, setInstaJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modals state
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [showCancel, setShowCancel] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(false);

  useScrollLock(!!selectedBooking || showCancel || showReschedule);

  const [loadFailed, setLoadFailed] = useState(false);

  const fetchBookings = async () => {
    try {
      API.get("/insta/jobs").then(r => setInstaJobs(r.data?.jobs || [])).catch(() => {});
      const res = await API.get("/bookings");
      const data = res.data;
      const reported = Number(res.headers?.['x-total-count']);
      if (Number.isFinite(reported)) setTotalBookings(reported);
      // Format backend data to match UI needs
      const formatted = data.map(b => ({
        ...b,
        id: b._id,
        service: b.serviceName,
        total: (b.totalAmount || 0) + (b.extraCharges?.filter(c => c.status !== 'declined' && !c.item.includes('Travel Charge') && !c.item.includes('Night Charge')).reduce((sum, c) => sum + (c.amount || 0), 0) || 0),
        date: b.bookingDate,
        time: b.bookingTime,
        status: (b.status === 'pending' && b.offerStatus === 'countered') ? 'provider_countered' : b.status,
        negotiation: b.negotiation,
        serviceLocation: b.serviceLocation,
        providerAddress: b.providerId ? `${b.providerId.address || ''} ${b.providerId.city ? `, ${b.providerId.city}` : ''}` : '',
        partnerName: b.providerId && typeof b.providerId === 'object' ? (b.providerId.shopName || b.providerId.ownerName || '') : '',
      }));
      setBookings(formatted);
      setLoadFailed(false);
      return formatted;
    } catch (err) {
      console.error("Failed to fetch bookings", err);
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  // Opened from a notification for one booking: its details open.
  const linkedBookingId = searchParams.get("bookingId");
  useEffect(() => {
    if (!linkedBookingId || !bookings.length) return;
    const linked = bookings.find(b => b.id === linkedBookingId);
    if (linked) setSelectedBooking(linked);
  }, [linkedBookingId, bookings]);

  useEffect(() => {
    fetchBookings();

    const handleUpdate = () => {
      fetchBookings();
    };

    window.addEventListener('BOOKING_REJECTED', handleUpdate);
    window.addEventListener('NEW_NOTIFICATION', handleUpdate);

    return () => {
      window.removeEventListener('BOOKING_REJECTED', handleUpdate);
      window.removeEventListener('NEW_NOTIFICATION', handleUpdate);
    };
  }, []);

  const filtered = filter === "all" ? bookings : bookings.filter(b => b.status === filter);
  const instaGroup = (j) => (j.status === "CANCELLED" ? "cancelled" : ["PAYMENT_COMPLETED", "CLOSED"].includes(j.status) ? "completed" : "confirmed");
  const shownInsta = instaJobs.filter(j => filter === "all" || instaGroup(j) === filter);

  const taxesOf = (b) => (b.gstAmount || 0) + (b.platformFee || 0);

  const handleCancel = async () => {
    try {
      await API.put(`/bookings/${selectedBooking.id}`, { status: "cancelled" });
      toast({ title: "Booking Cancelled", variant: "destructive" });
      setShowCancel(false);
      fetchBookings(); // Refresh list
    } catch (err) {
      toast({ title: "Operation Failed", variant: "destructive" });
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!newDate || !newTime) return;
    try {
      await API.put(`/bookings/${selectedBooking.id}`, {
        bookingDate: newDate,
        bookingTime: newTime
      });
      toast({ title: "Booking Rescheduled" });
      setShowReschedule(false);
      fetchBookings();
    } catch (err) {
      toast({ title: "Could not reschedule", description: err.response?.data?.message, variant: "destructive" });
    }
  };

  const handleRebook = async (booking) => {
    if (booking.requiredProviderCategory === "sewak") {
      navigate("/");
      toast({ title: "Choose the service again", description: "Pick it from Sewak services at today's price." });
      return;
    }
    const partnerId = booking.providerId?._id || booking.providerId;
    if (!partnerId) {
      navigate("/shops");
      return;
    }
    try {
      const [{ data: provider }, { data: offered }] = await Promise.all([
        API.get(`/public/providers/${partnerId}`),
        API.get(`/public/services/${partnerId}`),
      ]);
      const basket = rebookCheckout({ booking, provider: provider.data || provider, services: offered.services, combos: offered.combos });
      if (basket) {
        localStorage.setItem("rozsewa_checkout_data", JSON.stringify(basket));
        navigate("/checkout");
        return;
      }
      toast({ title: "That service has changed", description: "Here is what this partner offers now." });
      navigate(`/shop/${partnerId}`);
    } catch {
      toast({ title: "Could not open this partner", description: "They may no longer be available. Please choose another.", variant: "destructive" });
    }
  };

  const handleDownloadInvoice = () => {
    toast({ title: "Downloading Invoice", description: "Generating printable invoice..." });
    setTimeout(() => {
      const taxes = taxesOf(selectedBooking);
      const fromWallet = selectedBooking.walletPaid || 0;
      const basePrice = selectedBooking.total + fromWallet - taxes - (selectedBooking.travelCharge?.amount || 0) - (selectedBooking.extraCharges?.filter(c => c.status !== 'declined').reduce((sum, c) => sum + (c.amount || 0), 0) || 0);
      const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Invoice #${bookingRef(selectedBooking.id)}</title>
    <style>
        body { font-family: 'Inter', system-ui, -apple-system, sans-serif; color: #1e293b; padding: 40px; max-width: 600px; margin: 0 auto; background: #f8fafc; }
        .invoice-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 24px; padding: 40px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.05); }
        .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px dashed #e2e8f0; padding-bottom: 20px; margin-bottom: 20px; }
        .logo { font-size: 24px; font-weight: 900; color: #7c3aed; text-decoration: none; }
        .invoice-title { font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; text-align: right; }
        .details-grid { display: grid; grid-template-cols: 1fr 1fr; gap: 16px; margin-bottom: 30px; }
        .detail-item h4 { margin: 0 0 4px 0; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #94a3b8; letter-spacing: 0.1em; }
        .detail-item p { margin: 0; font-size: 13px; font-weight: 700; color: #334155; }
        .table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
        .table th { text-align: left; padding: 10px 0; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #94a3b8; border-bottom: 1px solid #e2e8f0; }
        .table td { padding: 16px 0; font-size: 13px; font-weight: 700; border-bottom: 1px solid #f1f5f9; }
        .table td.amount { text-align: right; }
        .table th.amount { text-align: right; }
        .totals { display: flex; flex-direction: column; gap: 10px; border-top: 2px dashed #e2e8f0; padding-top: 20px; }
        .total-row { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; color: #64748b; }
        .total-row.grand-total { font-size: 20px; font-weight: 900; color: #1e293b; margin-top: 10px; border-top: 1px solid #f1f5f9; padding-top: 10px; }
        .footer { text-align: center; margin-top: 40px; font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }
        @media print {
            body { background: white; padding: 0; }
            .invoice-card { border: none; box-shadow: none; padding: 0; }
        }
    </style>
</head>
<body>
    <div class="invoice-card">
        <div class="header">
            <span class="logo">RozSewa</span>
            <div class="invoice-title">
                Invoice<br>
                <span style="font-size: 11px; font-family: monospace; font-weight: 700;">#${bookingRef(selectedBooking.id)}</span>
            </div>
        </div>
        <div class="details-grid">
            <div class="detail-item">
                <h4>Customer</h4>
                <p>${user?.name || 'Valued Customer'}</p>
            </div>
            <div class="detail-item" style="text-align: right;">
                <h4>Provider</h4>
                <p>${selectedBooking.partnerName || 'Not assigned'}</p>
            </div>
            <div class="detail-item">
                <h4>Date & Time</h4>
                <p>${selectedBooking.date} • ${selectedBooking.time}</p>
            </div>
            <div class="detail-item" style="text-align: right;">
                <h4>Payment Mode</h4>
                <p>${selectedBooking.paymentMode === 'after' ? 'Cash on Delivery' : 'Online Payment'}</p>
            </div>
        </div>
        <table class="table">
            <thead>
                <tr>
                    <th>Description</th>
                    <th class="amount">Amount</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>${selectedBooking.service}</td>
                    <td class="amount">₹${basePrice}</td>
                </tr>
                ${selectedBooking.travelCharge?.amount > 0 ? `
                <tr>
                    <td>Travel Charge</td>
                    <td class="amount">₹${selectedBooking.travelCharge.amount}</td>
                </tr>
                ` : ''}
                ${(selectedBooking.extraCharges || []).filter(extra => extra.status !== 'declined').map(extra => `
                <tr>
                    <td>${extra.item}</td>
                    <td class="amount">₹${extra.amount}</td>
                </tr>
                `).join('')}
            </tbody>
        </table>
        <div class="totals">
            <div class="total-row">
                <span>Subtotal</span>
                <span>₹${selectedBooking.total + fromWallet - taxes}</span>
            </div>
            <div class="total-row">
                <span>Taxes & Fees</span>
                <span>₹${taxes}</span>
            </div>${fromWallet > 0 ? `
            <div class="total-row">
                <span>Paid from Wallet</span>
                <span>-₹${fromWallet}</span>
            </div>` : ''}
            <div class="total-row grand-total">
                <span>Total Paid</span>
                <style>
                  .grand-total-val { color: #7c3aed; }
                  @media (prefers-color-scheme: dark) {
                    .grand-total-val { color: #a78bfa; }
                  }
                </style>
                <span class="grand-total-val">₹${selectedBooking.total}</span>
            </div>
        </div>
        <div class="footer">
            Thank you for using RozSewa!
        </div>
    </div>
    <script>
        window.onload = function() {
            window.print();
        }
    </script>
</body>
</html>`;

      const link = document.createElement("a");
      link.href = "data:text/html;charset=utf-8," + encodeURIComponent(htmlContent);
      link.download = `Invoice_${bookingRef(selectedBooking.id)}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }, 1000);
  };

  // A provider's counter-offer is recorded as booking.partnerCounterOffer /
  // offerStatus: 'countered' (set by the real provider flow in
  // IncomingRequestModal.jsx via PATCH /bookings/:id/status). The
  // accept-counter/reject-counter routes instead read a separate, never-
  // populated booking.negotiation field — calling them here always failed
  // with "no counter offer to accept", since negotiation.status was never
  // actually set. PUT /bookings/:id with counterDecision is the endpoint
  // that reads partnerCounterOffer/offerStatus for real.
  // After accepting, that booking's chat with the partner opens — only once
  // the server has confirmed it. One tap at a time per booking.
  const [acceptingId, setAcceptingId] = useState(null);
  // The booking whose chat opened after accepting (the details sheet stays shut).
  const [chatBooking, setChatBooking] = useState(null);
  const openChatFor = async (id) => {
    const list = await fetchBookings();
    const booking = (list || []).find(b => b.id === id);
    if (booking) {
      setChatBooking(booking);
      setIsChatOpen(true);
    }
  };
  const handleAcceptCounter = async (id) => {
    if (acceptingId) return;
    setAcceptingId(id);
    try {
      await API.put(`/bookings/${id}`, { counterDecision: 'accept' });
      toast({ title: "Price Accepted!", description: "Booking is now confirmed. Chat with your partner." });
      await openChatFor(id);
    } catch (err) {
      toast({ title: "Failed to accept price", description: err.response?.data?.message, variant: "destructive" });
      fetchBookings();
    } finally {
      setAcceptingId(null);
    }
  };

  const handleRejectCounter = async (id) => {
    try {
      await API.put(`/bookings/${id}`, { counterDecision: 'reject' });
      toast({ title: "Price Rejected", description: "Booking has been cancelled." });
      fetchBookings();
    } catch (err) {
      toast({ title: "Failed to reject price", description: err.response?.data?.message, variant: "destructive" });
    }
  };

  const handleAcceptProposedSchedule = async (id) => {
    try {
      await API.patch(`/bookings/${id}/accept-schedule`);
      toast({ title: "Schedule Accepted", description: "Your booking is now confirmed." });
      fetchBookings();
    } catch (err) {
      toast({ title: "Failed to accept schedule", variant: "destructive" });
    }
  };

  const handleRejectProposedSchedule = async (id) => {
    try {
      await API.patch(`/bookings/${id}/reject-schedule`);
      toast({ title: "Schedule Rejected", description: "The provider has been notified." });
      fetchBookings();
    } catch (err) {
      toast({ title: "Failed to reject schedule", variant: "destructive" });
    }
  };

  const openDetails = (booking) => {
    setSelectedBooking(booking);
  };

  const hasProposedTime = (b) => b.status === "pending" && b.proposedSchedule && b.proposedSchedule.status === "pending";
  const statusLabel = (b) => hasProposedTime(b) ? "Reschedule proposed" : ({
    pending: "Waiting for partner",
    confirmed: "Confirmed",
    on_the_way: "Partner on the way",
    started: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    provider_countered: "Counter-offer received",
  }[b.status] || String(b.status).replace(/_/g, " "));
  const statusTone = (b) => hasProposedTime(b) ? statusColors.pending : (statusColors[b.status] || statusColors.pending);
  const serviceLabel = (s) => String(s || "").replace(/ \(Standard Service\)/g, "");
  const niceDate = (d) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ""));
    if (!m) return d === "ASAP" ? "As soon as possible" : d;
    return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  };
  const FILTERS = [
    { id: "all", label: "All" },
    { id: "confirmed", label: "Confirmed" },
    { id: "completed", label: "Completed" },
    { id: "cancelled", label: "Cancelled" },
  ];
  const btn = {
    primary: "flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-[13.5px] font-semibold text-white hover:bg-blue-700",
    outline: "flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2.5 text-[13.5px] font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800",
    danger: "flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 py-2.5 text-[13.5px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-500/10",
    amber: "flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-[13.5px] font-semibold text-white hover:bg-amber-600",
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-24 md:pb-0">
      <PageHeader
        title="My bookings"
        subtitle={`${(totalBookings ?? bookings.length) + instaJobs.length} total bookings`}
      />

      <main className="mx-auto max-w-2xl px-4 pb-6">
        {/* Filters */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-1 scrollbar-hide">
          {FILTERS.map(f => (
            <button key={f.id} type="button" onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-[13px] font-medium transition-colors ${filter === f.id
                ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"}`}>
              {f.label}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="mt-4 space-y-3">
          {loadFailed && bookings.length === 0 && <LoadError what="your bookings" onRetry={fetchBookings} />}
          {!loadFailed && !isLoading && filtered.length === 0 && shownInsta.length === 0 && (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-900">
                <Package className="h-8 w-8 text-slate-400" />
              </div>
              <p className="mt-4 text-[16px] font-semibold text-slate-900 dark:text-white">No bookings here</p>
              <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">Your bookings will show up here once you book a service.</p>
              <button type="button" onClick={() => navigate("/home")} className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-blue-700">
                Book a service
              </button>
            </div>
          )}

          {shownInsta.map((j) => (
            <div key={j._id} data-insta-job={j.jobCode} onClick={() => navigate("/insta-work")}
              className="cursor-pointer rounded-2xl border border-slate-200 p-4 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">Insta Work</span>
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">{String(j.status).replace(/_/g, " ").toLowerCase()}</span>
                    <span className="text-[11px] text-slate-400">{j.jobCode}</span>
                  </div>
                  <h3 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{j.serviceName}</h3>
                  {j.providerId?.ownerName && <p className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">with {j.providerId.ownerName}</p>}
                </div>
                <p className="shrink-0 text-[16px] font-semibold text-slate-900 dark:text-white">₹{j.finalAmount || j.estimateAmount || 0}</p>
              </div>
              <div className="mt-3 space-y-1.5 text-[12.5px] text-slate-600 dark:text-slate-300">
                <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-slate-400" />{new Date(j.scheduledFor || j.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
                <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><span className="line-clamp-1">{j.address}</span></p>
              </div>
            </div>
          ))}

          {filtered.map((booking, i) => (
            <motion.div key={booking.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}
              onClick={() => openDetails(booking)}
              className="cursor-pointer rounded-2xl border border-slate-200 p-4 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${statusTone(booking)}`}>{statusLabel(booking)}</span>
                    <span className="text-[11px] text-slate-400">#{bookingRef(booking.id)}</span>
                  </div>
                  <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-slate-900 dark:text-white">{serviceLabel(booking.service)}</h3>
                  {booking.partnerName && <p className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">with {booking.partnerName}</p>}
                </div>
                <p className="shrink-0 text-[16px] font-semibold text-slate-900 dark:text-white">₹{booking.total}</p>
              </div>

              <div className="mt-3 space-y-1.5 text-[12.5px] text-slate-600 dark:text-slate-300">
                <p className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                  {niceDate(booking.date)}{booking.time && booking.time !== "ASAP" ? ` · ${booking.time}` : ""}
                </p>
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span className="line-clamp-1">
                    <span className="font-medium">{booking.serviceLocation === "shop" ? "At shop" : "At home"}</span>
                    {" · "}{booking.serviceLocation === "shop" ? "Provider's shop" : booking.address}
                  </span>
                </p>
              </div>

              {booking.status === "cancelled" && (booking.cancelledBy || booking.cancellationReason) && (
                <p className="mt-2 line-clamp-2 text-[12.5px] text-red-600 dark:text-red-400">
                  {cancelledByLabel(booking.cancelledBy)}{booking.cancellationReason ? `: "${booking.cancellationReason}"` : ""}
                </p>
              )}
              {booking.status === "provider_countered" && (
                <p className="mt-2 rounded-lg bg-purple-50 px-3 py-2 text-[12.5px] font-medium text-purple-700 dark:bg-purple-500/10 dark:text-purple-300">
                  {booking.partnerName || "The partner"} offered ₹{booking.partnerCounterTotal ?? booking.partnerCounterOffer}
                  {booking.customerOffer ? ` (your offer ₹${booking.customerOffer})` : ""}
                </p>
              )}
              {hasProposedTime(booking) && (
                <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  <p className="font-semibold">New time proposed: {niceDate(booking.proposedSchedule.date)} · {booking.proposedSchedule.time}</p>
                  {booking.proposedSchedule.message && <p className="mt-0.5 italic">"{booking.proposedSchedule.message}"</p>}
                </div>
              )}

              {/* Quick actions */}
              {(hasProposedTime(booking) || booking.status === "completed" || ["confirmed", "on_the_way", "started"].includes(booking.status) || booking.status === "provider_countered") && (
                <div className="mt-3 flex gap-2" onClick={e => e.stopPropagation()}>
                  {hasProposedTime(booking) ? (
                    <>
                      <button type="button" onClick={(e) => { e.stopPropagation(); handleRejectProposedSchedule(booking.id); }} className={btn.danger}>Decline time</button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); handleAcceptProposedSchedule(booking.id); }} className={btn.amber}>Accept time</button>
                    </>
                  ) : (
                    <>
                      {booking.status === "completed" && (
                        <button type="button" onClick={() => handleRebook(booking)} className={btn.outline}>
                          <RotateCcw className="h-4 w-4" /> Book again
                        </button>
                      )}
                      {/* Every booking in progress can be tracked, this booking
                          rather than whichever one Live Tracking picks first. */}
                      {["confirmed", "on_the_way", "started"].includes(booking.status) && (
                        booking.extraStatus === "pending" ? (
                          // The partner cannot finish until this is answered.
                          <button type="button" onClick={() => navigate(`/tracking?bookingId=${booking.id}`)} data-extra-review className={btn.amber}>
                            Approve extra charges <ChevronRight className="h-4 w-4" />
                          </button>
                        ) : (
                          <button type="button" onClick={() => navigate(`/tracking?bookingId=${booking.id}`)} className={btn.primary}>
                            Track service <ChevronRight className="h-4 w-4" />
                          </button>
                        )
                      )}
                      {booking.status === "provider_countered" && (
                        <>
                          <button type="button" onClick={(e) => { e.stopPropagation(); handleRejectCounter(booking.id); }} className={btn.danger}>Reject price</button>
                          <button type="button" disabled={acceptingId === booking.id} onClick={(e) => { e.stopPropagation(); handleAcceptCounter(booking.id); }} className={`${btn.primary} disabled:opacity-60`}>
                            Accept ₹{booking.partnerCounterTotal ?? booking.partnerCounterOffer ?? booking.negotiation?.providerCounterAmount}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </div>

        {/* Booking details */}
        <AnimatePresence>
          {selectedBooking && !showCancel && !showReschedule && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedBooking(null)}
              className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
              <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 300 }} onClick={e => e.stopPropagation()}
                role="dialog" aria-label="Booking details"
                className="flex max-h-[90vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl">

                <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
                  <div className="min-w-0">
                    <span className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${statusTone(selectedBooking)}`}>{statusLabel(selectedBooking)}</span>
                    <h3 className="mt-1.5 text-[18px] font-semibold leading-snug text-slate-900 dark:text-white">{serviceLabel(selectedBooking.service)}</h3>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">Booking #{bookingRef(selectedBooking.id)}</p>
                  </div>
                  <button type="button" onClick={() => setSelectedBooking(null)} aria-label="Close"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                  {/* Booking facts */}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[
                      { label: "Provider", value: selectedBooking.partnerName || "Not assigned yet" },
                      { label: "When", value: `${niceDate(selectedBooking.date)}${selectedBooking.time && selectedBooking.time !== "ASAP" ? ` · ${selectedBooking.time}` : ""}` },
                      { label: "Where", value: selectedBooking.serviceLocation === "shop" ? "At the provider's shop" : "At home" },
                      selectedBooking.serviceLocation === "shop" && selectedBooking.providerAddress?.trim() && { label: "Shop location", value: selectedBooking.providerAddress },
                      selectedBooking.serviceLocation !== "shop" && selectedBooking.address && { label: "Service address", value: selectedBooking.address },
                    ].filter(Boolean).map((r) => (
                      <div key={r.label} className="flex items-start justify-between gap-4 py-3">
                        <span className="text-[13px] text-slate-500 dark:text-slate-400">{r.label}</span>
                        <span className="max-w-[62%] text-right text-[13.5px] font-medium text-slate-900 dark:text-white">{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {selectedBooking.customerNotes && (
                    <div className="mt-1 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                      <p className="text-[12px] text-slate-500">Your note</p>
                      <p className="mt-0.5 whitespace-pre-line break-words text-[13.5px] text-slate-800 dark:text-slate-200">{selectedBooking.customerNotes}</p>
                    </div>
                  )}
                  {selectedBooking.workshop?.status && (
                    <div className="mt-3 rounded-xl bg-orange-50 p-3 dark:bg-orange-500/10">
                      <p className="text-[12.5px] font-semibold text-orange-700 dark:text-orange-300">{{ pickup_pending: 'Workshop: pickup OTP sent', at_workshop: 'Workshop: item at workshop', return_pending: 'Workshop: return OTP sent', returned: 'Workshop: item returned' }[selectedBooking.workshop.status]}</p>
                      {selectedBooking.workshop.reason && <p className="mt-0.5 text-[12px] text-orange-600 dark:text-orange-400">"{selectedBooking.workshop.reason}"</p>}
                    </div>
                  )}
                  {selectedBooking.status === 'cancelled' && (selectedBooking.cancelledBy || selectedBooking.cancellationReason) && (
                    <div className="mt-3 rounded-xl bg-red-50 p-3 dark:bg-red-500/10">
                      <p className="text-[12.5px] font-semibold text-red-700 dark:text-red-300">{cancelledByLabel(selectedBooking.cancelledBy)}</p>
                      {selectedBooking.cancellationReason && <p className="mt-0.5 text-[12px] text-red-600 dark:text-red-400">Reason: {selectedBooking.cancellationReason}</p>}
                    </div>
                  )}

                  <div className="-mx-5 my-4 h-2 bg-slate-100 dark:bg-slate-950" />

                  {/* Payment summary */}
                  <h4 className="text-[15px] font-semibold text-slate-900 dark:text-white">Payment summary</h4>
                  <div className="mt-2 space-y-2.5 text-[13.5px]">
                    {(() => {
                      const extraItemsOnly = selectedBooking.extraCharges?.filter(c => c.item && c.status !== 'declined' && !c.item.toLowerCase().includes('travel charge')) || [];
                      const extraSum = extraItemsOnly.reduce((sum, c) => sum + (c.amount || 0), 0);
                      const travelAmt = selectedBooking.travelCharge?.amount || 0;
                      const servicePrice = Math.max(0, selectedBooking.total + (selectedBooking.walletPaid || 0) - travelAmt - extraSum - taxesOf(selectedBooking));
                      return (
                        <>
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Service price</span><span>₹{servicePrice}</span></div>
                          {travelAmt > 0 && <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Travel charge</span><span>₹{travelAmt}</span></div>}
                          {extraItemsOnly.map((extra, idx) => (
                            <div key={idx} className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">+ {extra.item}</span><span>₹{extra.amount}</span></div>
                          ))}
                        </>
                      );
                    })()}
                    <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Taxes &amp; fee</span><span>₹{taxesOf(selectedBooking)}</span></div>
                    {selectedBooking.walletPaid > 0 && (
                      <div className="flex justify-between text-emerald-600"><span>Paid from wallet</span><span>−₹{selectedBooking.walletPaid}</span></div>
                    )}
                    <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-700">
                      {selectedBooking.paymentMode === 'after' && !['completed', 'cancelled'].includes(selectedBooking.status) ? (
                        <>
                          <span className="font-semibold text-amber-700 dark:text-amber-400">To pay (cash after service)</span>
                          <span className="text-[17px] font-semibold text-amber-700 dark:text-amber-400">₹{selectedBooking.total}</span>
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-slate-900 dark:text-white">{selectedBooking.paymentStatus === 'paid' ? 'Total paid' : 'Total amount'}</span>
                          <span className="text-[17px] font-semibold text-slate-900 dark:text-white">₹{selectedBooking.total}</span>
                        </>
                      )}
                    </div>

                    {((selectedBooking.customerOffer !== undefined && selectedBooking.customerOffer !== null) || (selectedBooking.negotiation && selectedBooking.negotiation.userProposedAmount)) && (
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                        <p className="text-[12px] font-semibold text-slate-500">Price offers</p>
                        <div className="mt-1.5 flex justify-between"><span className="text-slate-600 dark:text-slate-400">You offered</span><span>₹{selectedBooking.customerOffer || selectedBooking.negotiation?.userProposedAmount}</span></div>
                        {(selectedBooking.partnerCounterOffer || selectedBooking.negotiation?.providerCounterAmount) && (
                          <>
                            <div className="mt-1 flex justify-between text-purple-700 dark:text-purple-300"><span>Partner countered</span><span>₹{selectedBooking.partnerCounterOffer || selectedBooking.negotiation?.providerCounterAmount}</span></div>
                            <div className="flex justify-between text-[12px] text-slate-500"><span>With taxes &amp; fees</span><span>₹{selectedBooking.partnerCounterTotal ?? selectedBooking.partnerCounterOffer ?? selectedBooking.negotiation?.providerCounterAmount}</span></div>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Chat while the job is in progress; reschedule only before the partner sets out. */}
                  {["confirmed", "on_the_way", "started"].includes(selectedBooking.status) && (
                    <div className="mt-4 flex gap-2">
                      {selectedBooking.status === "confirmed" && (
                        <button type="button" onClick={() => setShowReschedule(true)} className={btn.outline}>
                          <Calendar className="h-4 w-4" /> Reschedule
                        </button>
                      )}
                      <button type="button" onClick={() => setIsChatOpen(true)} className={btn.outline}>
                        <MessageCircle className="h-4 w-4" /> Chat with partner
                      </button>
                    </div>
                  )}

                  {hasProposedTime(selectedBooking) && (
                    <div className="mt-4 flex gap-2">
                      <button type="button" onClick={() => { handleRejectProposedSchedule(selectedBooking.id); setSelectedBooking(null); }} className={btn.danger}>Decline time</button>
                      <button type="button" onClick={() => { handleAcceptProposedSchedule(selectedBooking.id); setSelectedBooking(null); }} className={btn.amber}>Accept time</button>
                    </div>
                  )}

                  <button type="button" onClick={() => navigate("/complaint")} className="mt-4 flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 text-left text-[13.5px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
                    <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" /> Report an issue</span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </button>
                </div>

                {/* Footer */}
                <div className="border-t border-slate-100 p-4 dark:border-slate-800">
                  {selectedBooking.status === "completed" ? (
                    <button type="button" onClick={handleDownloadInvoice} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14.5px] font-semibold text-white hover:bg-blue-700">
                      <Download className="h-5 w-5" /> Download invoice
                    </button>
                  ) : selectedBooking.status === "pending" ? (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setSelectedBooking(null)} className={`${btn.outline} py-3`}>Close</button>
                      <button type="button" onClick={() => { setShowCancel(true); }} className="flex flex-1 items-center justify-center rounded-xl bg-red-600 py-3 text-[14px] font-semibold text-white hover:bg-red-700">
                        Cancel booking
                      </button>
                    </div>
                  ) : selectedBooking.status === "provider_countered" ? (
                    <div className="flex gap-2">
                      <button type="button" onClick={async () => { await handleRejectCounter(selectedBooking.id); setSelectedBooking(null); }} className={`${btn.danger} py-3`}>
                        Reject price
                      </button>
                      <button type="button" onClick={async () => { await handleAcceptCounter(selectedBooking.id); setSelectedBooking(null); }} className="flex flex-1 items-center justify-center rounded-xl bg-purple-600 py-3 text-[14px] font-semibold text-white hover:bg-purple-700">
                        Accept counter
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setSelectedBooking(null)} className={`${btn.outline} w-full py-3`}>Close</button>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Reschedule Modal */}
        <AnimatePresence>
          {showReschedule && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex items-end justify-center bg-foreground/50 backdrop-blur-sm sm:items-center p-4">
              <motion.div initial={{ y: 100 }} animate={{ y: 0 }} exit={{ y: 100 }} className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-2xl">
                <h3 className="text-lg font-semibold text-foreground mb-1">Reschedule Booking</h3>
                <p className="text-xs text-muted-foreground mb-4">Select a new date and time</p>
                <form onSubmit={handleReschedule} className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-muted-foreground block mb-1">Date</label>
                    <input type="date" required value={newDate} onChange={e => setNewDate(e.target.value)} className="w-full rounded-xl border border-border bg-background p-3 text-sm focus:border-primary focus:ring-2 focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-muted-foreground block mb-1">Time</label>
                    <input type="time" required value={newTime} onChange={e => setNewTime(e.target.value)} className="w-full rounded-xl border border-border bg-background p-3 text-sm focus:border-primary focus:ring-2 focus:outline-none" />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button type="button" onClick={() => setShowReschedule(false)} className="flex-1 rounded-xl border border-border py-3 text-xs font-bold hover:bg-muted">Back</button>
                    <button type="submit" className="flex-1 rounded-xl bg-primary py-3 text-xs font-bold text-primary-foreground">Confirm</button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Cancel Modal */}
        <AnimatePresence>
          {showCancel && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/50 backdrop-blur-sm p-4">
              <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="w-full max-w-sm rounded-2xl bg-card p-6 shadow-2xl text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/30">
                  <X className="h-8 w-8 text-rose-600" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Cancel Booking?</h3>
                <p className="text-xs text-muted-foreground mt-2 mb-6">Are you sure you want to cancel this booking? A cancellation fee may apply as per policy.</p>
                <div className="flex gap-3">
                  <button onClick={() => setShowCancel(false)} className="flex-1 rounded-xl border border-border py-3.5 text-sm font-bold hover:bg-muted">Keep It</button>
                  <button onClick={handleCancel} className="flex-1 rounded-xl bg-rose-600 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-rose-700">Yes, Cancel</button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      <BottomNav />

      <ChatModal 
        isOpen={isChatOpen} 
        onClose={() => { setIsChatOpen(false); setChatBooking(null); }} 
        bookingId={(chatBooking || selectedBooking)?.id} 
        userType="User" 
        recipientName={(chatBooking || selectedBooking)?.providerId?.shopName || (chatBooking || selectedBooking)?.providerId?.ownerName || (chatBooking || selectedBooking)?.providerId?.name}
      />
    </div>
  );
};

export default ServiceHistory;
