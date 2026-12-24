import { locate, tellLocationProblem } from "@/lib/liveLocation";
import { useState, useEffect, useCallback } from "react";
import { useScrollLock } from "@/lib/scrollLock";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  MapPin,
  CreditCard,
  Wallet,
  Tag,
  Clock,
  Plus,
  Home,
  Briefcase,
  X,
  Check,
  ShieldCheck,
  Copy,
  Navigation,
  Zap,
  FileText,
  Radar,
  Trash2,
  Loader2,
  Moon,
  Minus,
  ChevronRight,
  BadgePercent,
  ReceiptText,
  PlusCircle,
  Pencil,
  Phone,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import PageHeader from "@/modules/user/components/PageHeader";
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import {
  GoogleMap,
  useJsApiLoader,
  MarkerF,
  Autocomplete,
} from "@react-google-maps/api";
import API from "@/lib/api";
import CoinRedeemCard from "@/components/CoinRedeemCard";
import { bannerIdForBooking } from "@/lib/bannerTracking";

const mapContainerStyle = { width: "100%", height: "200px" };
const center = { lat: 28.6139, lng: 77.209 }; // Delhi

// YYYY-MM-DD of the customer's own calendar day. toISOString() is the UTC day,
// which between 00:00 and 05:30 IST is still yesterday — a night booking for
// a 24/7 partner went out dated the day before.
const localDateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const dates = Array.from({ length: 7 }, (_, i) => {
  const d = new Date();
  d.setDate(d.getDate() + i);
  return {
    day: d.toLocaleDateString("en", { weekday: "short" }),
    date: d.getDate(),
    full: localDateKey(d),
  };
});

const libraries = ["places"];

// The short reference a booking is known by on every other screen, and the one
// the admin booking search matches on. Showing the whole database id here gave
// the customer a reference nobody they quoted it to would recognise.
const bookingRef = (id) => (id || "").toString().slice(-6).toUpperCase();

// ─── Small UC-style pieces for the cart ─────────────────────────
const Sheet = ({ open, onClose, title, children, footer }) => (
  <AnimatePresence>
    {open && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      >
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 28, stiffness: 300 }}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label={title}
          className="relative flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute -top-12 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-900 shadow dark:bg-slate-800 dark:text-white"
          >
            <X className="h-5 w-5" />
          </button>
          {title && <h3 className="px-5 pb-3 pt-5 text-[20px] font-semibold text-slate-900 dark:text-white">{title}</h3>}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
          {footer && <div className="border-t border-slate-100 p-4 dark:border-slate-800">{footer}</div>}
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);

const CartRow = ({ icon: Icon, iconClass = "text-slate-700 dark:text-slate-300", title, sub, right, onClick }) => (
  <button type="button" onClick={onClick} className="flex w-full items-center gap-3.5 py-4 text-left">
    <Icon className={`h-5 w-5 shrink-0 ${iconClass}`} strokeWidth={1.75} />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[15px] text-slate-900 dark:text-white">{title}</span>
      {sub && <span className="block truncate text-[12.5px] text-slate-500 dark:text-slate-400">{sub}</span>}
    </span>
    {right ?? <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />}
  </button>
);

const CheckRow = ({ checked, onChange, disabled, icon: Icon, title, sub }) => (
  <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${checked ? "border-violet-500 bg-violet-50 dark:bg-violet-500/10" : "border-slate-200 dark:border-slate-800"}`}>
    <input type="checkbox" className="sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${checked ? "border-violet-600 bg-violet-600" : "border-slate-300 dark:border-slate-600"}`}>
      {checked && <Check className="h-3 w-3 stroke-[3] text-white" />}
    </span>
    <Icon className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" />
    <span className="min-w-0 flex-1">
      <span className="block text-[14px] text-slate-900 dark:text-white">{title}</span>
      {sub && <span className="block text-[12px] text-slate-500 dark:text-slate-400">{sub}</span>}
    </span>
  </label>
);

const RadioRow = ({ checked, onClick, title, sub }) => (
  <button type="button" role="radio" aria-checked={checked} onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left">
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] text-slate-900 dark:text-white">{title}</span>
      {sub && <span className="block text-[12.5px] text-slate-500 dark:text-slate-400">{sub}</span>}
    </span>
    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? "border-violet-600" : "border-slate-300 dark:border-slate-600"}`}>
      {checked && <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />}
    </span>
  </button>
);

const OptionCard = ({ selected, onSelect, children }) => (
  <div
    role="radio"
    aria-checked={selected}
    tabIndex={0}
    onClick={onSelect}
    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect()}
    className={`relative cursor-pointer rounded-2xl border p-4 pr-10 ${selected ? "border-violet-500" : "border-slate-200 dark:border-slate-700"}`}
  >
    <span className={`absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full border-2 ${selected ? "border-violet-600" : "border-slate-300 dark:border-slate-600"}`}>
      {selected && <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />}
    </span>
    {children}
  </div>
);

const SummaryLine = ({ icon: Icon, text, onEdit }) => (
  <div className="flex items-center gap-3 py-1.5">
    <Icon className="h-4 w-4 shrink-0 text-slate-500" />
    <p className="min-w-0 flex-1 truncate text-[13.5px] text-slate-700 dark:text-slate-300">{text}</p>
    {onEdit && (
      <button type="button" onClick={onEdit} aria-label="Change" className="p-1 text-slate-500 hover:text-violet-700">
        <Pencil className="h-4 w-4" />
      </button>
    )}
  </div>
);

const BillLine = ({ label, note, value, tone = "", bold = false }) => (
  <div className="flex items-start justify-between gap-4">
    <span className={bold ? "font-semibold" : "text-slate-600 dark:text-slate-400"}>
      {label}
      {note && <span className="block text-[11.5px] text-slate-400">{note}</span>}
    </span>
    <span className={`shrink-0 ${bold ? "font-semibold" : ""} ${tone}`}>{value}</span>
  </div>
);

const Checkout = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, serviceMode, updateUser } = useAuth();

  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries,
  });
  const providerLabel = serviceMode === "sewak" ? "Sewak" : "Local Expert";
  const providerLabelLower = serviceMode === "sewak" ? "sewak" : "local expert";
  const providerLabelPlural = serviceMode === "sewak" ? "sewaks" : "local experts";
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [paymentMode, setPaymentMode] = useState("now");
  const [contributeWelfare, setContributeWelfare] = useState(false);
  const WELFARE_FUND_AMOUNT = 10;
  const [coupon, setCoupon] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [serviceNotes, setServiceNotes] = useState("");
  const [appliedCouponData, setAppliedCouponData] = useState(null);
  const [customerOffer, setCustomerOffer] = useState("");
  const [providerHours, setProviderHours] = useState({
    openingTime: "09:00 AM",
    closingTime: "06:00 PM",
    availability: [],
    bookedSlots: [],
    roundTheClock: false,
  });
  const [providerDetails, setProviderDetails] = useState(null);
  const [userProposedAmount, setUserProposedAmount] = useState("");
  const [travelDistanceKm, setTravelDistanceKm] = useState(null);
  const [serviceLocation, setServiceLocation] = useState("home");
  const [gstPercent, setGstPercent] = useState(0);
  const [platformFee, setPlatformFee] = useState(0);
  // RozSewa Coins hold reserved for this checkout, or null. Only the id is
  // ever sent onward — the server re-derives the discount from it.
  const [coinRedemption, setCoinRedemption] = useState(null);
  // The customer's wallet, spent only when they tick it. The server works out
  // the amount again from the real balance.
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWallet, setUseWallet] = useState(false);
  const isCustomer = user?.role === "customer" || user?.role === "user";
  useEffect(() => {
    if (!isCustomer) return;
    API.get("/wallet")
      .then(({ data }) => setWalletBalance(data.usableAtCheckout ? Math.max(0, Number(data.balance) || 0) : 0))
      .catch(() => setWalletBalance(0));
  }, [isCustomer]);
  // When the basket came from an offer card, whether coins may stack on it is
  // an admin decision per offer. The server enforces it; this only hides the
  // control so the customer isn't offered something that will be rejected.
  const [offerAllowsCoins, setOfferAllowsCoins] = useState(true);

  const checkoutData = JSON.parse(
    localStorage.getItem("rozsewa_checkout_data"),
  ) || {
    shopName: "Provider",
    category: "General",
    items: [{ name: "Demo Service", price: 499, qty: 1 }],
    total: 499,
  };

  // Opened with nothing chosen (an old link, a reload after booking).
  useEffect(() => {
    if (!localStorage.getItem("rozsewa_checkout_data")) navigate("/", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // At Home is offered only when the partner has Home Visit on and every
  // chosen service offers it (a service can be shop-only).
  const itemTypes = (checkoutData.items || []).map(i => i.serviceType).filter(t => Array.isArray(t) && t.length);
  const homeVisitOffered =
    !(providerDetails && providerDetails.providerCategory !== "sewak" && providerDetails.isHomeVisitAvailable === false) &&
    itemTypes.every(t => t.includes("home") || t.includes("both"));
  useEffect(() => {
    if (!homeVisitOffered && serviceLocation === "home" && checkoutData.requiredProviderCategory !== "sewak") {
      setServiceLocation("shop");
    }
  }, [homeVisitOffered, serviceLocation, checkoutData.requiredProviderCategory]);

  useEffect(() => {
    const fetchProviderHours = async () => {
      if (checkoutData.providerId) {
        try {
          const { data } = await API.get(
            `/public/providers/${checkoutData.providerId}`,
          );
          if (data) {
            const pData = data.data || data;
            setProviderDetails(pData);
            // Online payment switched off for this provider: pay-after only.
            if (pData.onlinePaymentDisabled) setPaymentMode("after");
            // serviceLocation defaults to "home"; a provider with Home Visit
            // switched off must start on At-Shop, not on a disabled option.
            if (pData.providerCategory !== "sewak" && pData.isHomeVisitAvailable === false) {
              setServiceLocation("shop");
            }
            setProviderHours({
              openingTime: pData.openingTime || "09:00 AM",
              closingTime: pData.closingTime || "06:00 PM",
              availability: pData.availability || [],
              bookedSlots: pData.bookedSlots || [],
              // 24/7 partner: every hour of every day is bookable, whatever
              // the weekly schedule says (either field means 24/7).
              roundTheClock: !!(pData.is24x7 || pData.isEmergencyEnabled),
            });
          }
        } catch (error) {
          console.error("Failed to fetch provider hours:", error);
        }
      }
    };
    fetchProviderHours();
  }, [checkoutData.providerId]);

  useEffect(() => {
    const fetchCategoryFees = async () => {
      if (checkoutData.category && checkoutData.category !== "General") {
        try {
          const { data } = await API.get(`/public/categories/${encodeURIComponent(checkoutData.category)}`);
          if (data) {
            setGstPercent(data.gstPercent || 0);
            setPlatformFee(data.platformFee || 0);
          }
        } catch (error) {
          console.error("Failed to fetch category fees:", error);
        }
      }
    };
    fetchCategoryFees();
  }, [checkoutData.category]);

  const defaultAddresses = [
    {
      id: 1,
      label: "Home",
      address: "123 MG Road, Lucknow, UP 226001",
      icon: "home",
      location: { type: "Point", coordinates: [80.9462, 26.8467] },
    },
    {
      id: 2,
      label: "Office",
      address: "456 Hazratganj, Lucknow, UP 226001",
      icon: "office",
      location: { type: "Point", coordinates: [80.9462, 26.8467] },
    },
  ];

  const generateTimeSlots = () => {
    if (providerHours.roundTheClock) {
      return Array.from({ length: 24 }, (_, i) => {
        const hour = i % 12 || 12;
        return `${hour.toString().padStart(2, "0")}:00 ${i < 12 ? "AM" : "PM"}`;
      });
    }

    let startStr = providerHours.openingTime;
    let endStr = providerHours.closingTime;

    if (selectedDate && providerHours.availability?.length > 0) {
      const dateObj = new Date(selectedDate);
      const dayName = dateObj.toLocaleDateString("en", { weekday: "long" });
      const dayAvail = providerHours.availability.find(
        (d) => d.day.toLowerCase() === dayName.toLowerCase(),
      );

      if (dayAvail) {
        if (!dayAvail.isActive) {
          return []; // Closed on this day
        }
        if (dayAvail.startTime) startStr = dayAvail.startTime;
        if (dayAvail.endTime) endStr = dayAvail.endTime;
      }
    }

    const parseTime = (t) => {
      if (!t) return 9;
      const parts = t.split(" ");
      if (parts[0].includes(":")) {
        let [hours, minutes] = parts[0].split(":");
        hours = parseInt(hours, 10);
        if (parts.length > 1) {
          const modifier = parts[1];
          if (hours === 12)
            hours = modifier === "AM" || modifier === "am" ? 0 : 12;
          else if (modifier === "PM" || modifier === "pm") hours += 12;
        }
        return hours;
      }
      return 9;
    };

    const start = parseTime(startStr);
    const end = parseTime(endStr);
    const slots = [];
    for (let i = start; i <= end; i++) {
      let hour = i % 12 || 12;
      let ampm = i < 12 ? "AM" : "PM";
      slots.push(`${hour.toString().padStart(2, "0")}:00 ${ampm}`);
    }
    return slots;
  };

  const timeSlots = generateTimeSlots();

  const availableSlots = timeSlots.filter((t) => {
    // Helper to convert "HH:mm AM/PM" to minutes
    const toMinutes = (timeStr) => {
      if (!timeStr) return 0;
      const parts = timeStr.split(" ");
      let [h, m] = parts[0].split(":").map(Number);
      if (parts[1]) {
        const modifier = parts[1].toLowerCase();
        if (modifier === "pm" && h < 12) h += 12;
        if (modifier === "am" && h === 12) h = 0;
      }
      return h * 60 + (m || 0);
    };

    const slotStartMins = toMinutes(t);

    // 1. Filter out past times for today
    if (selectedDate === localDateKey(new Date())) {
      const now = new Date();
      const currentMins = now.getHours() * 60 + now.getMinutes();
      // Only allow slots that are in the future
      if (slotStartMins <= currentMins) return false;
    }

    // 2. Filter out already booked slots considering their duration
    if (providerHours.bookedSlots && providerHours.bookedSlots.length > 0) {
      const isBooked = providerHours.bookedSlots.some((b) => {
        if (b.date !== selectedDate) return false;
        const bookedStart = toMinutes(b.time);
        const bookedEnd = bookedStart + (b.duration || 30);
        // The slot is unavailable if it falls within an existing booking's duration
        return slotStartMins >= bookedStart && slotStartMins < bookedEnd;
      });
      if (isBooked) return false;
    }

    return true;
  });

  const subtotal = checkoutData.total || 499;
  const serviceNames =
    checkoutData.items?.length > 0
      ? checkoutData.items.map((i) => i.name).join(", ")
      : "General Service";

  // New features
  const [isExpress, setIsExpress] = useState(false);
  const EXPRESS_FEE = checkoutData?.expressPrice || 0;

  // Address state (Sync with backend user)
  const [addresses, setAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [newAddress, setNewAddress] = useState({ label: "", address: "" });
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);

  useScrollLock(showAddressModal);

  // Auto-geocode legacy addresses that have no coordinates
  useEffect(() => {
    if (
      selectedAddress &&
      selectedAddress.address &&
      (!selectedAddress.location ||
        !selectedAddress.location.coordinates ||
        selectedAddress.location.coordinates.length < 2)
    ) {
      if (
        isLoaded &&
        window.google &&
        window.google.maps &&
        window.google.maps.Geocoder
      ) {
        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode(
          { address: selectedAddress.address },
          (results, status) => {
            if (status === "OK" && results && results[0]) {
              const newLocation = {
                type: "Point",
                coordinates: [
                  results[0].geometry.location.lng(),
                  results[0].geometry.location.lat(),
                ],
              };
              setSelectedAddress((prev) => ({
                ...prev,
                location: newLocation,
              }));
            }
          },
        );
      }
    }
  }, [selectedAddress, isLoaded]);

  // Booking Confirmed
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [bookingId, setBookingId] = useState("");
  const [currentBookingStatus, setCurrentBookingStatus] = useState("pending");
  const [createdBooking, setCreatedBooking] = useState(null);

  useEffect(() => {
    if (user?.addresses) {
      setAddresses(user.addresses);
      if (!selectedAddress && user.addresses.length > 0) {
        setSelectedAddress(user.addresses[0]);
      }
    }
  }, [user]);

  const [distanceChargeConfig, setDistanceChargeConfig] = useState(null);
  const [nightChargeConfig, setNightChargeConfig] = useState(null);

  useEffect(() => {
    // Auto-load copied coupon
    const lastCopied = localStorage.getItem("rozsewa_last_copied_coupon");
    if (lastCopied) {
      setCoupon(lastCopied);
      localStorage.removeItem("rozsewa_last_copied_coupon");
    }

    const fetchConfig = async () => {
      try {
        const { data } = await API.get("/public/config");
        if (data && data.distanceCharge) {
          setDistanceChargeConfig(data.distanceCharge);
        }
        if (data && data.nightCharge) {
          setNightChargeConfig(data.nightCharge);
        }
      } catch (err) {
        console.error("Failed to fetch public config:", err);
      }
    };
    fetchConfig();
  }, []);

  // The travel distance the booking will actually be charged on.
  //
  // This has to be the same straight-line figure the server works out when
  // the booking is created, because that is the one that ends up on the
  // booking and on the bill. Asking Google for the driving distance gave a
  // longer, truer-looking number, and the customer was then quoted a price
  // that no booking was ever made at — road distance is never shorter than
  // straight-line, so the two disagreed on every booking where Maps loaded.
  useEffect(() => {
    if (
      !distanceChargeConfig?.enabled ||
      !providerDetails?.location?.coordinates ||
      !selectedAddress?.location?.coordinates
    ) {
      setTravelDistanceKm(null);
      return;
    }

    const bLon = Number(selectedAddress.location.coordinates[0]);
    const bLat = Number(selectedAddress.location.coordinates[1]);
    const pLon = Number(providerDetails.location.coordinates[0]);
    const pLat = Number(providerDetails.location.coordinates[1]);

    if (isNaN(bLon) || isNaN(pLon) || isNaN(bLat) || isNaN(pLat)) {
      setTravelDistanceKm(null);
      return;
    }

    // Haversine, matching DistanceChargeService.calculateDistance on the server.
    const toRad = (value) => (value * Math.PI) / 180;
    const dLat = toRad(pLat - bLat);
    const dLon = toRad(pLon - bLon);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(bLat)) *
      Math.cos(toRad(pLat)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
    const straightDistanceKm =
      6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    setTravelDistanceKm(straightDistanceKm);
  }, [selectedAddress, providerDetails, distanceChargeConfig]);

  useEffect(() => {
    let interval;
    if (bookingConfirmed && bookingId) {
      // Prevent hardware back button from going back to checkout form
      window.history.pushState(null, "", window.location.href);
      const handlePopState = () => {
        navigate("/my-bookings", { replace: true });
      };
      window.addEventListener("popstate", handlePopState);

      const handleRejected = (e) => {
        const { bookingId: rejectedId, cancellationReason } = e.detail || {};
        if (rejectedId === bookingId) {
          setCurrentBookingStatus("cancelled");
          toast({
            title: "Booking Cancelled",
            description: cancellationReason
              ? `Reason: "${cancellationReason}"`
              : "The provider has rejected your request.",
            variant: "destructive",
          });
        }
      };
      window.addEventListener("BOOKING_REJECTED", handleRejected);

      const handleScheduleProposed = (e) => {
        const { bookingId: proposedId } = e.detail;
        if (proposedId === bookingId) {
          toast({
            title: "Schedule Proposed",
            description: "The provider proposed a new time for your booking.",
          });
          navigate(`/tracking?bookingId=${bookingId}`, { replace: true });
        }
      };
      window.addEventListener("SCHEDULE_PROPOSED", handleScheduleProposed);

      const handleCounterOfferReceived = (e) => {
        const { bookingId: counteredId } = e.detail;
        if (counteredId === bookingId) {
          toast({
            title: "Counter-Offer Received",
            description: "The provider proposed a new price for your booking.",
          });
          navigate(`/tracking?bookingId=${bookingId}`, { replace: true });
        }
      };
      window.addEventListener(
        "COUNTER_OFFER_RECEIVED",
        handleCounterOfferReceived,
      );

      interval = setInterval(async () => {
        try {
          const { data } = await API.get("/bookings");
          const myBooking = data.find((b) => b._id === bookingId);
          if (myBooking) {
            setCurrentBookingStatus(myBooking.status);
            setCreatedBooking(myBooking);

            // Redirect to tracking page if a reschedule or counter-offer has been proposed
            if (
              (myBooking.proposedSchedule &&
                myBooking.proposedSchedule.status === "pending") ||
              myBooking.offerStatus === "countered"
            ) {
              clearInterval(interval);
              navigate(`/tracking?bookingId=${bookingId}`, { replace: true });
              return;
            }

            if (myBooking.status !== "pending") {
              clearInterval(interval);
            }
          }
        } catch (err) { }
      }, 3000);

      return () => {
        clearInterval(interval);
        window.removeEventListener("popstate", handlePopState);
        window.removeEventListener("BOOKING_REJECTED", handleRejected);
        window.removeEventListener("SCHEDULE_PROPOSED", handleScheduleProposed);
        window.removeEventListener(
          "COUNTER_OFFER_RECEIVED",
          handleCounterOfferReceived,
        );
      };
    }
  }, [bookingConfirmed, bookingId, navigate]);

  const handleCancelBooking = () => {
    if (!bookingId) return;

    toast({
      title: "Cancel Booking",
      description: "Are you sure you want to cancel this booking request?",
      variant: "destructive",
      action: (
        <ToastAction
          altText="Confirm Cancel"
          onClick={async () => {
            try {
              await API.put(`/bookings/${bookingId}`, { status: "cancelled" });
              toast({
                title: "Booking Cancelled",
                description: "Your booking request has been cancelled.",
                variant: "default",
              });
              setCreatedBooking((b) => ({ ...b, cancelledBy: "user" }));
              setCurrentBookingStatus("cancelled");
            } catch (err) {
              toast({
                title: "Failed to cancel booking",
                variant: "destructive",
              });
            }
          }}
        >
          Yes, Cancel
        </ToastAction>
      ),
    });
  };

  const applyCoupon = async () => {
    try {
      const { data } = await API.post("/public/coupons/validate", {
        code: coupon,
        amount: subtotal,
        providerId: checkoutData.providerId || null,
      });

      setAppliedCouponData(data);
      setCouponApplied(true);
      setShowConfetti(true);
      toast({
        title: "Coupon Applied!",
        description: `You saved with ${data.code}`,
      });
      setTimeout(() => setShowConfetti(false), 2000);
    } catch (err) {
      toast({
        title: "Invalid Coupon",
        description:
          err.response?.data?.message || "This code is expired or incorrect.",
        variant: "destructive",
      });
      setCoupon("");
    }
  };

  let couponDiscount = 0;
  if (couponApplied && appliedCouponData) {
    if (appliedCouponData.discount.includes("%")) {
      const percent = parseInt(appliedCouponData.discount);
      couponDiscount = Math.round(subtotal * (percent / 100));
    } else {
      couponDiscount =
        parseInt(appliedCouponData.discount.replace(/[^0-9]/g, "")) || 0;
    }
  }

  // Cap couponDiscount to subtotal
  couponDiscount = Math.min(couponDiscount, subtotal);

  // Bargaining is a Local Expert (partner) feature only. Sewak bookings have a
  // fixed rate, so they never show the offer box and never send an offer.
  const isSewakBooking =
    checkoutData.requiredProviderCategory === "sewak" ||
    providerDetails?.providerCategory === "sewak";

  // Parse bargaining customerOffer
  const hasCustomOffer =
    !isSewakBooking && customerOffer !== "" && !isNaN(Number(customerOffer));
  const parsedCustomerOffer = hasCustomOffer
    ? Number(customerOffer)
    : subtotal - couponDiscount;

  // Calculate bargain discount
  const bargainDiscount = Math.max(
    0,
    subtotal - couponDiscount - parsedCustomerOffer,
  );
  const totalDiscount = couponDiscount + bargainDiscount;

  // Final subtotal price to pay after discounts (before express fees)
  const payableSubtotal = parsedCustomerOffer;

  // Calculate dynamic travel charge if provider is known
  let estimatedTravelCharge = distanceChargeConfig?.enabled
    ? Number(distanceChargeConfig.fallbackCharge || 40)
    : 0;
  // Same sanity cap as DistanceChargeService: a distance no home visit could
  // cover means a saved location is wrong, so the fallback charge applies.
  let calculatedDistanceKm =
    travelDistanceKm !== null && travelDistanceKm > 200 ? null : travelDistanceKm;
  let appliedDistanceConfig = distanceChargeConfig;

  if (
    distanceChargeConfig?.enabled &&
    providerDetails &&
    calculatedDistanceKm !== null
  ) {
    let distanceKm = calculatedDistanceKm;

    const categoryId =
      typeof providerDetails.vendorType === "object"
        ? providerDetails.vendorType?._id?.toString()
        : providerDetails.vendorType?.toString();
    let cfg = distanceChargeConfig;
    if (
      categoryId &&
      cfg.categoryOverrides &&
      cfg.categoryOverrides[categoryId]
    ) {
      cfg = { ...cfg, ...cfg.categoryOverrides[categoryId] };
    }
    appliedDistanceConfig = cfg;

    if (cfg.maximumDistance && distanceKm > cfg.maximumDistance) {
      distanceKm = cfg.maximumDistance;
    }

    let charge = 0;
    if (distanceKm <= cfg.baseDistance) {
      charge = cfg.baseFee;
    } else {
      charge =
        cfg.baseFee + (distanceKm - cfg.baseDistance) * cfg.extraFeePerKm;
    }
    if (cfg.maximumCharge && charge > cfg.maximumCharge) {
      charge = cfg.maximumCharge;
    }
    switch (cfg.rounding) {
      case "up":
        charge = Math.ceil(charge);
        break;
      case "down":
        charge = Math.floor(charge);
        break;
      case "none":
        break;
      case "nearest":
      default:
        charge = Math.round(charge);
        break;
    }
    estimatedTravelCharge = charge;
  }

  if (serviceLocation === "shop") {
    estimatedTravelCharge = 0;
  }

  const getNightChargeAmount = () => {
    if (!selectedTime || !nightChargeConfig) return 0;

    // Partner/Sewak is an on/off switch, not a category override — a
    // provider whose type has it turned off skips the charge entirely.
    const isSewak = providerDetails?.providerCategory === "sewak";
    const appliesToThisProvider = isSewak
      ? nightChargeConfig.applyToSewak !== false
      : nightChargeConfig.applyToPartner !== false;
    if (!appliesToThisProvider) return 0;

    // Check if category override is active
    const categoryOverride = providerDetails?.vendorType;
    let isActive = nightChargeConfig.enabled;
    const isFlat = nightChargeConfig.chargeType === "flat";
    let percentage = nightChargeConfig.defaultPercent || 0;
    let flatAmount = nightChargeConfig.defaultFlatAmount || 0;

    if (categoryOverride && categoryOverride.hasNightCharge !== undefined) {
      isActive = categoryOverride.hasNightCharge;
      percentage = categoryOverride.nightChargePercent;
      flatAmount = categoryOverride.nightChargeFlatAmount;
    }

    if (!isActive) return 0;
    if (!isFlat && percentage <= 0) return 0;
    if (isFlat && flatAmount <= 0) return 0;

    const timeToMins = (tStr) => {
      if (!tStr) return 0;
      const parts = tStr.split(" ");
      if (!parts[0].includes(":")) return 0;
      let [h, m] = parts[0].split(":").map(Number);
      if (parts.length > 1) {
        if (parts[1].toLowerCase() === "pm" && h < 12) h += 12;
        if (parts[1].toLowerCase() === "am" && h === 12) h = 0;
      }
      return h * 60 + m;
    };

    const selMins = timeToMins(selectedTime);
    const startMins = timeToMins(nightChargeConfig.startTime || "21:00");
    const endMins = timeToMins(nightChargeConfig.endTime || "06:00");

    let isNight = false;
    if (startMins <= endMins) {
      isNight = selMins >= startMins && selMins <= endMins;
    } else {
      isNight = selMins >= startMins || selMins <= endMins;
    }

    if (isNight) {
      return isFlat ? Math.round(flatAmount) : Math.round((subtotal * percentage) / 100);
    }
    return 0;
  };

  const nightChargeAmount = getNightChargeAmount();

  const calculatedGstAmount = Math.round((payableSubtotal * gstPercent) / 100);

  // Gross bill before any RozSewa Coins are applied. The coin card is quoted
  // against this figure, and the backend recomputes the same cap from its own
  // pricing before honouring the discount.
  const grossTotal =
    payableSubtotal +
    (isExpress ? EXPRESS_FEE : 0) +
    estimatedTravelCharge +
    nightChargeAmount +
    calculatedGstAmount +
    platformFee;

  const coinDiscount = coinRedemption?.discount || 0;
  // Cash bookings never touch this — the provider collects cash directly,
  // and a platform contribution must never pass through their hands.
  const welfareFundAmount = (paymentMode === "now" && contributeWelfare) ? WELFARE_FUND_AMOUNT : 0;
  // Travel is settled on the partner's distance, so the wallet covers the rest.
  const walletCovers = Math.min(walletBalance, Math.max(0, grossTotal - estimatedTravelCharge - coinDiscount));
  const walletUsed = useWallet ? Math.round(walletCovers * 100) / 100 : 0;
  const total = Math.max(0, Math.round((grossTotal - coinDiscount - walletUsed) * 100) / 100) + welfareFundAmount;

  // Calculate minimum allowed offer (e.g. max 30% discount on subtotal)
  const minAllowedOffer = Math.floor(subtotal * 0.7);

  // Validation flags for custom offer
  const isOfferTooLow = hasCustomOffer && payableSubtotal < minAllowedOffer;
  const isOfferTooHigh =
    hasCustomOffer && payableSubtotal > subtotal - couponDiscount;
  const isOfferNegative = hasCustomOffer && payableSubtotal < 0;
  const isOfferInvalid = isOfferTooLow || isOfferTooHigh || isOfferNegative;

  const handleDetectLocation = () => {
    if ("geolocation" in navigator) {
      setIsFetchingLocation(true);
      locate(
        (pos) => {
          if (window.google && window.google.maps) {
            const geocoder = new window.google.maps.Geocoder();
            const latlng = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            };

            return new Promise((done) => geocoder.geocode({ location: latlng }, (results, status) => {
              if (status === "OK" && results[0]) {
                setNewAddress((prev) => ({
                  ...prev,
                  address: results[0].formatted_address,
                  location: {
                    type: "Point",
                    coordinates: [pos.coords.longitude, pos.coords.latitude],
                  },
                }));
              } else {
                toast({
                  title: "Detection Failed",
                  description: "Could not fetch address.",
                  variant: "destructive",
                });
              }
              setIsFetchingLocation(false);
              done();
            }));
          }
          setIsFetchingLocation(false);
          return undefined;
        },
        (err) => { setIsFetchingLocation(false); tellLocationProblem(err); },
      );
    }
  };

  const onMapClick = useCallback((e) => {
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    setNewAddress((prev) => ({
      ...prev,
      location: { type: "Point", coordinates: [lng, lat] },
    }));

    if (window.google && window.google.maps) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat, lng } }, (results, status) => {
        if (status === "OK" && results[0]) {
          setNewAddress((prev) => ({
            ...prev,
            address: results[0].formatted_address,
          }));
        }
      });
    }
  }, []);

  const [autocomplete, setAutocomplete] = useState(null);

  const onLoadAutocomplete = (autocompleteObj) => {
    setAutocomplete(autocompleteObj);
  };

  const onPlaceChanged = () => {
    if (autocomplete !== null) {
      const place = autocomplete.getPlace();
      if (place.geometry) {
        const lat = place.geometry.location.lat();
        const lng = place.geometry.location.lng();
        setNewAddress((prev) => ({
          ...prev,
          address: place.formatted_address,
          location: { type: "Point", coordinates: [lng, lat] },
        }));
      }
    }
  };

  const handleSaveNewAddress = async () => {
    if (!newAddress.label || !newAddress.address) {
      toast({
        title: "Validation Error",
        description: "Please provide both a label and an address.",
        variant: "destructive",
      });
      return;
    }

    let locationToSave = newAddress.location;

    // Fallback Geocoding if user typed an address but didn't drop a map pin
    if (
      !locationToSave &&
      isLoaded &&
      window.google &&
      window.google.maps &&
      window.google.maps.Geocoder
    ) {
      try {
        const geocoder = new window.google.maps.Geocoder();
        const results = await new Promise((resolve, reject) => {
          geocoder.geocode({ address: newAddress.address }, (res, status) => {
            if (status === "OK") resolve(res);
            else reject(status);
          });
        });
        if (results && results[0]) {
          locationToSave = {
            type: "Point",
            coordinates: [
              results[0].geometry.location.lng(),
              results[0].geometry.location.lat(),
            ],
          };
        }
      } catch (err) {
        console.warn("Geocoding failed, saving without coordinates", err);
      }
    }

    const updated = [
      ...addresses,
      {
        label: newAddress.label,
        address: newAddress.address,
        icon: "home",
        location: locationToSave,
      },
    ];

    try {
      const { data } = await API.put("/auth/profile", { addresses: updated });
      const savedAddresses = data.addresses || data.user?.addresses || updated;
      toast({ title: "Address Saved" });
      setNewAddress({ label: "", address: "" });
      setShowNewAddressForm(false);
      setShowAddressModal(false);
      setAddresses(savedAddresses);
      setSelectedAddress(savedAddresses[savedAddresses.length - 1]);
      updateUser({ addresses: savedAddresses });
    } catch (err) {
      toast({ title: "Failed to save address", variant: "destructive" });
    }
  };

  const handleDeleteAddress = async (e, addressId) => {
    e.stopPropagation();
    try {
      const updated = addresses.filter((a) => a._id !== addressId);
      await API.put("/auth/profile", { addresses: updated });
      setAddresses(updated);
      toast({ title: "Address deleted" });
      if (selectedAddress?._id === addressId) {
        setSelectedAddress(updated.length > 0 ? updated[0] : null);
      }
      updateUser({ addresses: updated });
    } catch (err) {
      toast({ title: "Failed to delete address", variant: "destructive" });
    }
  };

  const loadRazorpay = () => {
    return new Promise((resolve) => {
      // index.html already loads this SDK eagerly, so by the time checkout
      // is reached it's normally already present — re-injecting and waiting
      // on a fresh <script> load on every single payment attempt was pure
      // added latency in front of the Razorpay modal opening at all.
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

  const processBooking = async () => {
    if (userProposedAmount && Number(userProposedAmount) >= total) {
      toast({
        title: "Invalid Price",
        description:
          "Your proposed price must be less than the actual total amount.",
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);
    try {
      const bookingData = {
        serviceId:
          checkoutData.serviceId || checkoutData.items?.[0]?.id || "DEMO-ID",
        serviceName: serviceNames,
        providerId: checkoutData.providerId || null,
        // Credits the partner's banner if the customer came from tapping it.
        bannerId: bannerIdForBooking(checkoutData.providerId),
        requiredProviderCategory:
          checkoutData.requiredProviderCategory || "partner",
        bookingDate: isExpress ? "ASAP" : selectedDate,
        bookingTime: isExpress ? "ASAP" : selectedTime,
        // Service total only — welfareFundAmount travels separately so the
        // server's own trusted total (which drives provider payout) never
        // includes it, even as a fallback.
        totalAmount: total - welfareFundAmount,
        welfareFundAmount,
        address: selectedAddress
          ? selectedAddress.address
          : serviceLocation === "shop"
            ? "Shop Address (Customer Visits)"
            : "",
        location: selectedAddress
          ? selectedAddress.location
          : serviceLocation === "shop"
            ? { type: "Point", coordinates: [0, 0] }
            : undefined,
        paymentMode: paymentMode,
        couponCode: appliedCouponData?.code || "",
        discountAmount: totalDiscount,
        customerOffer: hasCustomOffer ? payableSubtotal : null,
        coinRedemptionId: coinRedemption?.redemptionId || null,
        useWallet: walletUsed > 0,
        items: checkoutData.items || [],
        userProposedAmount: userProposedAmount
          ? Number(userProposedAmount)
          : undefined,
        serviceLocation,
        customerNotes: serviceNotes.trim(),
      };

      const { data } = await API.post("/bookings", bookingData);

      setBookingId(data.booking._id);
      setCreatedBooking(data.booking);
      setBookingConfirmed(true);

      // Clear checkout data
      localStorage.removeItem("rozsewa_checkout_data");
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith("rozsewa_cart_")) {
          localStorage.removeItem(key);
        }
      });
    } catch (err) {
      setIsProcessing(false);
      // The booking never came into existence, so the coins reserved for it
      // must go straight back — otherwise the customer sees a reduced balance
      // after an error and has to wait for the server-side sweeper.
      await releaseCoinHold("Booking could not be created");
      toast({
        title: "Booking Failed",
        description:
          err.response?.data?.message ||
          "Failed to create booking request. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleConfirmBooking = () => {
    if (!isExpress && !selectedDate) {
      toast({
        title: "Select Date",
        description: "Please select a booking date.",
        variant: "destructive",
      });
      return;
    }
    if (!isExpress && !selectedTime) {
      toast({
        title: "Select Time",
        description: "Please select a time slot.",
        variant: "destructive",
      });
      return;
    }
    if (!selectedAddress && serviceLocation !== "shop") {
      toast({
        title: "Select Address",
        description: "Please select a delivery address.",
        variant: "destructive",
      });
      return;
    }
    if (isOfferInvalid) {
      toast({
        title: "Invalid Offer",
        description: "Your customer offer does not meet bargaining rules.",
        variant: "destructive",
      });
      return;
    }

    processBooking();
  };

  /**
   * Returns a reserved coin hold to the wallet. Called on every path where the
   * payment doesn't complete, so an abandoned checkout never strands the
   * balance. (The server also sweeps stale holds, but only after 30 minutes —
   * this makes the coins spendable again immediately.)
   */
  // Resolve the offer behind this basket, if any, to learn whether coins stack.
  useEffect(() => {
    const fromOffer = checkoutData?.fromOffer;
    if (!fromOffer) {
      setOfferAllowsCoins(true);
      return;
    }
    let cancelled = false;
    API.get("/public/offers")
      .then(({ data }) => {
        if (cancelled) return;
        const offer = (data.offers || []).find((o) => o._id === fromOffer);
        // An offer that has since expired simply stops constraining coins; the
        // server re-resolves the real price either way.
        setOfferAllowsCoins(offer ? Boolean(offer.allowCoins) : true);
      })
      .catch(() => setOfferAllowsCoins(true));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutData?.fromOffer]);

  const releaseCoinHold = async (reason) => {
    if (!coinRedemption?.redemptionId) return;
    try {
      await API.post("/coins/release", {
        redemptionId: coinRedemption.redemptionId,
        reason,
      });
    } catch (err) {
      // Non-critical: the server-side sweeper reclaims it regardless.
    }
    setCoinRedemption(null);
  };

  const handleRazorpayPayment = async () => {
    const res = await loadRazorpay();

    if (!res) {
      toast({
        title: "Razorpay SDK failed to load. Are you online?",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data: order } = await API.post("/payment/order", {
        amount: total,
        currency: "INR",
      });

      const options = {
        // The key the server raised the order under; a build-time test key
        // against a live order is what made Razorpay refuse the payment.
        key: order.key || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: order.amount,
        currency: order.currency,
        name: "RozSewa",
        description: `Booking for ${serviceNames}`,
        order_id: order.id,
        handler: async (response) => {
          try {
            const { data: verification } = await API.post(
              "/payment/verify",
              response,
            );
            if (verification.success) {
              processBooking();
            }
          } catch (err) {
            await releaseCoinHold("Payment verification failed");
            toast({
              title: "Payment Verification Failed",
              variant: "destructive",
            });
          }
        },
        prefill: {
          name: user?.name,
          email: user?.email,
          contact: user?.mobile,
        },
        theme: {
          color: "#10b981",
        },
        // Closing the Razorpay sheet without paying must not leave the coins
        // reserved — hand them straight back.
        modal: {
          ondismiss: () => releaseCoinHold("Checkout was closed"),
        },
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.on("payment.failed", async (response) => {
        await releaseCoinHold("Payment failed");
        toast({
          title: "Payment Failed",
          description: response?.error?.description,
          variant: "destructive",
        });
      });
      paymentObject.open();
    } catch (err) {
      await releaseCoinHold("Payment could not be started");
      toast({
        title: "Failed to initiate payment",
        description: err.message,
        variant: "destructive",
      });
    }
  };

  // ─── UC-style cart: sheets, quantities, next step ──────────────
  // Which bottom sheet is open: "slot" | "coupon" | "bill" | "offer" | null.
  // (The address picker keeps its own showAddressModal.)
  const [sheet, setSheet] = useState(null);
  useScrollLock(sheet !== null);
  // checkoutData is read from storage on every render; bumping this re-reads
  // it after a quantity change.
  const [, setCartTick] = useState(0);
  // Set when the address picker was opened on the way to choosing a slot.
  const [slotAfterAddress, setSlotAfterAddress] = useState(false);

  const needsAddress = serviceLocation !== "shop" && !selectedAddress;
  const needsSlot = !isExpress && (!selectedDate || !selectedTime);

  useEffect(() => {
    if (showAddressModal || !slotAfterAddress) return;
    setSlotAfterAddress(false);
    if (selectedAddress && !isExpress && (!selectedDate || !selectedTime)) setSheet("slot");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAddressModal]);

  // Quantities can change here only for a partner's own shop basket: an offer
  // basket is priced as a whole, and a Sewak basket lives in another store.
  const canEditQty =
    !!checkoutData.providerId &&
    !checkoutData.fromOffer &&
    checkoutData.requiredProviderCategory !== "sewak";

  const removeCoupon = () => {
    setCouponApplied(false);
    setAppliedCouponData(null);
    setCoupon("");
  };

  const changeQty = async (itemId, delta) => {
    const data = JSON.parse(localStorage.getItem("rozsewa_checkout_data") || "null");
    if (!data?.items) return;
    const items = data.items
      .map((i) => (i.id === itemId ? { ...i, qty: (i.qty || 1) + delta } : i))
      .filter((i) => (i.qty || 0) > 0);
    if (data.providerId) {
      const shopCart = Object.fromEntries(items.map((i) => [i.id, i.qty]));
      if (items.length) localStorage.setItem(`rozsewa_cart_shop_${data.providerId}`, JSON.stringify(shopCart));
      else localStorage.removeItem(`rozsewa_cart_shop_${data.providerId}`);
    }
    // The total changed, so a coupon, an offer or a coin hold worked out on
    // the old one no longer holds.
    if (couponApplied || customerOffer !== "") {
      toast({
        title: couponApplied ? "Coupon removed" : "Your offer was cleared",
        description: "Your cart changed, so please apply it again.",
      });
    }
    if (couponApplied) removeCoupon();
    setCustomerOffer("");
    if (coinRedemption) await releaseCoinHold("Cart changed");
    if (!items.length) {
      localStorage.removeItem("rozsewa_checkout_data");
      navigate(data.providerId ? `/shop/${data.providerId}` : "/home", { replace: true });
      return;
    }
    const total = items.reduce((s, i) => s + (Number(i.price) || 0) * (i.qty || 1), 0);
    const expressPrice = Math.max(0, ...items.map((i) => Number(i.expressPrice) || 0));
    localStorage.setItem(
      "rozsewa_checkout_data",
      JSON.stringify({ ...data, items, total, expressPrice, serviceId: items[0].id }),
    );
    setCartTick((t) => t + 1);
  };

  const slotLabel = (() => {
    if (isExpress) return "Instant · in about 45 mins";
    if (!selectedDate || !selectedTime) return "";
    const [y, m, d] = selectedDate.split("-").map(Number);
    const day = new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
    return `${day} · ${selectedTime}`;
  })();

  const primaryLabel = needsAddress
    ? needsSlot ? "Add address and slot" : "Add address"
    : needsSlot ? "Select slot" : "Confirm booking";

  const onPrimary = () => {
    if (needsAddress) {
      setSlotAfterAddress(needsSlot);
      setShowAddressModal(true);
      return;
    }
    if (needsSlot) {
      setSheet("slot");
      return;
    }
    handleConfirmBooking();
  };

  // ─── BOOKING CONFIRMED SCREEN ─────────────────────────────────
  if (bookingConfirmed) {
    return (
      <div className="min-h-screen bg-white dark:bg-slate-950 font-sans flex items-center justify-center px-4">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-full max-w-md text-center space-y-6"
        >
          {currentBookingStatus === "pending" ? (
            <div className="mx-auto flex h-48 w-48 items-center justify-center relative mb-8 mt-4">
              {/* Faint distance rings */}
              <div className="absolute inset-0 rounded-full border border-emerald-500/10" />
              <div className="absolute inset-8 rounded-full border border-emerald-500/10" />
              <div className="absolute inset-16 rounded-full border border-emerald-500/10" />

              {/* Radar Sweep */}
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 2.5, ease: "linear" }}
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "conic-gradient(from 0deg, transparent 70%, rgba(16, 185, 129, 0.4) 100%)",
                }}
              />

              {/* Multiple overlapping ripples */}
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  animate={{ scale: [0.5, 3], opacity: [0.6, 0] }}
                  transition={{
                    repeat: Infinity,
                    duration: 3,
                    ease: "easeOut",
                    delay: i * 1,
                  }}
                  className="absolute inset-0 m-auto h-16 w-16 bg-emerald-500 rounded-full"
                />
              ))}

              {/* Center Map Pin */}
              <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 shadow-[0_0_30px_rgba(16,185,129,0.5)] border-4 border-white dark:border-slate-800">
                <MapPin className="h-7 w-7 text-white animate-bounce" />
              </div>
            </div>
          ) : currentBookingStatus === "cancelled" ? (
            <div className="mx-auto flex h-48 w-48 items-center justify-center relative mb-8 mt-4">
              {/* Expanding Outer Ring */}
              <motion.div
                initial={{ scale: 0.8, opacity: 1, borderWidth: "12px" }}
                animate={{ scale: 1.6, opacity: 0, borderWidth: "0px" }}
                transition={{ duration: 1, ease: "easeOut" }}
                className="absolute inset-0 rounded-full border-rose-500 m-auto h-28 w-28"
              />

              {/* Main Cancel Circle */}
              <motion.div
                initial={{ scale: 0, rotate: -45 }}
                animate={{ scale: [0, 1.2, 1], rotate: 0 }}
                transition={{
                  type: "spring",
                  damping: 12,
                  stiffness: 150,
                  delay: 0.1,
                }}
                className="relative z-10 flex h-28 w-28 items-center justify-center rounded-full bg-rose-500 shadow-[0_0_50px_rgba(244,63,94,0.7)] border-4 border-rose-100 dark:border-rose-900"
              >
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.4, type: "spring", stiffness: 200 }}
                >
                  <X className="h-14 w-14 text-white stroke-[4]" />
                </motion.div>
              </motion.div>
            </div>
          ) : (
            <div className="mx-auto flex h-48 w-48 items-center justify-center relative mb-8 mt-4">
              {/* Expanding Outer Ring */}
              <motion.div
                initial={{ scale: 0.8, opacity: 1, borderWidth: "12px" }}
                animate={{ scale: 1.6, opacity: 0, borderWidth: "0px" }}
                transition={{ duration: 1, ease: "easeOut" }}
                className="absolute inset-0 rounded-full border-emerald-500 m-auto h-28 w-28"
              />

              {/* Main Success Circle */}
              <motion.div
                initial={{ scale: 0, rotate: -45 }}
                animate={{ scale: [0, 1.2, 1], rotate: 0 }}
                transition={{
                  type: "spring",
                  damping: 12,
                  stiffness: 150,
                  delay: 0.1,
                }}
                className="relative z-10 flex h-28 w-28 items-center justify-center rounded-full bg-emerald-500 shadow-[0_0_50px_rgba(16,185,129,0.7)] border-4 border-emerald-100 dark:border-emerald-900"
              >
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.4, type: "spring", stiffness: 200 }}
                >
                  <Check className="h-14 w-14 text-white stroke-[4]" />
                </motion.div>
              </motion.div>

              {/* Starburst Particles */}
              {[...Array(6)].map((_, i) => (
                <motion.div
                  key={`starburst-${i}`}
                  initial={{ scale: 0, x: 0, y: 0 }}
                  animate={{
                    scale: [0, 1.5, 0],
                    x: Math.cos((i * 60 - 30) * (Math.PI / 180)) * 90,
                    y: Math.sin((i * 60 - 30) * (Math.PI / 180)) * 90,
                  }}
                  transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
                  className="absolute m-auto h-3 w-3 bg-emerald-400 rounded-full"
                  style={{
                    left: "50%",
                    top: "50%",
                    marginLeft: "-6px",
                    marginTop: "-6px",
                  }}
                />
              ))}
            </div>
          )}

          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
              {currentBookingStatus === "pending"
                // A chosen partner was asked; an open request goes to everyone near.
                ? createdBooking?.providerId
                  ? `Waiting for ${providerDetails?.shopName || "your partner"}`
                  : `Finding Nearby ${providerLabel}...`
                : currentBookingStatus === "cancelled"
                  ? "Booking Cancelled ❌"
                  : `${providerLabel} Assigned! 🎉`}
            </h1>
            <p className="mt-2 text-sm font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
              {currentBookingStatus === "pending"
                ? createdBooking?.providerId
                  ? "Your request has been sent. We'll tell you as soon as they accept."
                  : `Broadcasting your request to all available ${providerLabelPlural} in your area. Please wait...`
                : currentBookingStatus === "cancelled"
                  ? createdBooking?.cancelledBy === "user"
                    ? "You cancelled this booking request."
                    : "This booking request was cancelled by the provider or has expired."
                  : paymentMode === "now"
                    ? `A ${providerLabelLower} has accepted your request! Please check your alerts for a 'Pay Now' notification.`
                    : `A ${providerLabelLower} has accepted your request and is assigned to you.`}
            </p>
          </div>

          <div className="rounded-[20px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-left shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700/50">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Booking ID
              </span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(bookingRef(bookingId));
                  toast({ title: "Copied!", description: bookingRef(bookingId) });
                }}
                className="flex items-center gap-1.5 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-600 dark:text-blue-400/80 transition-colors"
              >
                #{bookingRef(bookingId)} <Copy className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-start justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0 mr-4">
                Service
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white text-right line-clamp-2">
                {createdBooking?.serviceName || serviceNames}
              </span>
            </div>

            <div className="flex items-start justify-between gap-4">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0 mr-4">
                Location
              </span>
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300 text-right">
                {createdBooking?.address ||
                  selectedAddress?.address ||
                  "Address unavailable"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Date & Time
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {createdBooking
                  ? createdBooking.bookingDate === "ASAP"
                    ? "ASAP (Within 45m)"
                    : `${createdBooking.bookingDate} • ${createdBooking.bookingTime}`
                  : isExpress
                    ? "ASAP (Within 45m)"
                    : `${selectedDate} • ${selectedTime}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Total Amount
              </span>
              <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                ₹{createdBooking?.totalAmount || total}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Payment
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {createdBooking
                  ? createdBooking.paymentMode === "now"
                    ? "Online (Wait for Acceptance)"
                    : "Pay After Service"
                  : paymentMode === "now"
                    ? "Online (Wait for Acceptance)"
                    : "Pay After Service"}
              </span>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            {currentBookingStatus === "cancelled" ? (
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate("/home", { replace: true })}
                className="flex-1 rounded-[20px] bg-blue-600 text-white shadow-sm shadow-blue-600/20 hover:shadow-2xl py-4 text-sm font-semibold transition-all"
              >
                Go to Home
              </motion.button>
            ) : (
              <motion.button
                whileTap={{
                  scale: currentBookingStatus !== "pending" ? 0.97 : 1,
                }}
                onClick={() =>
                  currentBookingStatus !== "pending" &&
                  navigate(`/tracking?bookingId=${bookingId}`, { replace: true })
                }
                className={`flex-1 rounded-[20px] py-4 text-sm font-semibold transition-all ${currentBookingStatus !== "pending"
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20 hover:shadow-2xl"
                    : "bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                  }`}
              >
                {currentBookingStatus !== "pending"
                  ? "Track Booking"
                  : "Waiting for Provider..."}
              </motion.button>
            )}
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate("/my-bookings", { replace: true })}
              className="flex-1 rounded-[20px] border-2 border-slate-200 dark:border-slate-800 py-4 text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:bg-slate-900 transition-colors"
            >
              My Bookings
            </motion.button>
          </div>

          {currentBookingStatus === "pending" && (
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={handleCancelBooking}
              className="w-full mt-3 rounded-[20px] border-2 border-rose-500/20 bg-rose-50 dark:bg-rose-950/20 py-4 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition-all flex items-center justify-center gap-2"
            >
              <X className="h-4 w-4" /> Cancel Booking request
            </motion.button>
          )}
        </motion.div>
      </div>
    );
  }

  // ─── MAIN CHECKOUT (UC-style cart) ─────────────────────────────
  const items = checkoutData.items || [];
  const shownTotal = userProposedAmount || total;
  const itemLabel = (name) => String(name || "").replace(/ \(Standard Service\)$/, "");
  const slotReady = isExpress || (!!selectedDate && !!selectedTime);

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 font-sans text-slate-900 dark:text-slate-100">
      <PageHeader
        title="Your cart"
        subtitle={checkoutData.shopName}
        back={checkoutData.providerId ? `/shop/${checkoutData.providerId}` : undefined}
      />

      <main className="mx-auto max-w-2xl px-4 pb-56 md:pb-12">
        {/* Items */}
        <section className="py-4">
          <h2 className="text-[17px] font-semibold">{checkoutData.shopName}</h2>
          {checkoutData.category && checkoutData.category !== "General" && (
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{checkoutData.category}</p>
          )}
          <div className="mt-3 space-y-3 border-l-2 border-slate-200 pl-3 dark:border-slate-800">
            {items.map((item) => (
              <div key={item.id || item.name} className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-[14px] leading-snug text-slate-800 line-clamp-2 dark:text-slate-200">
                  {itemLabel(item.name)}
                </p>
                {canEditQty ? (
                  <div className="flex items-center rounded-lg border border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                    <button type="button" aria-label="Remove one" onClick={() => changeQty(item.id, -1)} disabled={isProcessing} className="px-2 py-1.5"><Minus className="h-3.5 w-3.5" /></button>
                    <span className="w-5 text-center text-[13px] font-semibold">{item.qty || 1}</span>
                    <button type="button" aria-label="Add one" onClick={() => changeQty(item.id, 1)} disabled={isProcessing} className="px-2 py-1.5"><Plus className="h-3.5 w-3.5" /></button>
                  </div>
                ) : (
                  <span className="text-[13px] text-slate-500">× {item.qty || 1}</span>
                )}
                <span className="w-16 shrink-0 text-right text-[14px] font-medium">₹{(Number(item.price) || 0) * (item.qty || 1)}</span>
              </div>
            ))}
          </div>
          {canEditQty && (
            <button
              type="button"
              onClick={() => navigate(`/shop/${checkoutData.providerId}`)}
              className="mt-4 flex items-center gap-2 text-[14px] font-semibold text-violet-700 dark:text-violet-300"
            >
              <PlusCircle className="h-4 w-4" /> Add more items
            </button>
          )}
        </section>

        {/* Where */}
        {checkoutData.requiredProviderCategory !== "sewak" && (() => {
          // Waiting for the partner's details: no choice to show yet.
          if (checkoutData.providerId && !providerDetails) return null;
          // Home Visit is off: At Shop only, with no greyed-out At Home card.
          if (!homeVisitOffered) {
            return (
              <>
                <div className="-mx-4 h-2 bg-slate-100 dark:bg-slate-900" />
                <section className="py-4" data-service-location="shop-only">
                  <h2 className="mb-3 text-[17px] font-semibold">Where do you want the service?</h2>
                  <div className="flex items-start gap-2.5 rounded-xl border border-violet-500 bg-violet-50 p-3 dark:bg-violet-500/10">
                    <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-violet-700 dark:text-violet-300" />
                    <span>
                      <span className="block text-[14px] font-semibold">At shop</span>
                      <span className="block text-[12px] text-slate-500 dark:text-slate-400">You visit the provider's shop. Home visit isn't offered for this booking.</span>
                    </span>
                  </div>
                </section>
              </>
            );
          }
          return (
            <>
              <div className="-mx-4 h-2 bg-slate-100 dark:bg-slate-900" />
              <section className="py-4">
                <h2 className="mb-3 text-[17px] font-semibold">Where do you want the service?</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: "home", Icon: Home, title: "At home", sub: "Professional visits you" },
                    { id: "shop", Icon: Briefcase, title: "At shop", sub: "You visit the shop" },
                  ].map(({ id, Icon, title, sub }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setServiceLocation(id)}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${serviceLocation === id ? "border-violet-500 bg-violet-50 dark:bg-violet-500/10" : "border-slate-200 dark:border-slate-800"}`}
                    >
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${serviceLocation === id ? "text-violet-700 dark:text-violet-300" : "text-slate-500"}`} />
                      <span>
                        <span className="block text-[14px] font-semibold">{title}</span>
                        <span className="block text-[12px] text-slate-500 dark:text-slate-400">{sub}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          );
        })()}

        <div className="-mx-4 h-2 bg-slate-100 dark:bg-slate-900" />

        {/* Coupons, offer, contact, bill */}
        <section className="divide-y divide-slate-100 dark:divide-slate-800">
          <CartRow
            icon={BadgePercent}
            iconClass="text-emerald-600"
            title="Coupons and offers"
            sub={couponApplied && appliedCouponData ? `${appliedCouponData.code} applied · you save ₹${couponDiscount}` : null}
            right={<span className="flex items-center gap-1 text-[14px] font-semibold text-violet-700 dark:text-violet-300">{couponApplied ? "Change" : "View all"} <ChevronRight className="h-4 w-4" /></span>}
            onClick={() => setSheet("coupon")}
          />
          {/* Bargain & Save */}
          {!isSewakBooking && (
            <section>
            <CartRow
              icon={Tag}
              title="Make an offer"
              sub={hasCustomOffer ? (isOfferInvalid ? "Your offer needs a change" : `Your offer: ₹${payableSubtotal}`) : "Propose your own price for this request"}
              onClick={() => setSheet("offer")}
            />
            </section>
          )}
          <CartRow
            icon={Phone}
            title={`${user?.name || "You"}${user?.mobile ? `, +91-${user.mobile}` : ""}`}
            right={<span className="text-[14px] font-semibold text-violet-700 dark:text-violet-300">Change</span>}
            onClick={() => navigate("/profile")}
          />
          <CartRow
            icon={ReceiptText}
            title={`Total bill ₹${shownTotal}`}
            sub={totalDiscount > 0 ? `You save ₹${totalDiscount} · tap to see the breakup` : "Incl. taxes & charges · tap to see the breakup"}
            onClick={() => setSheet("bill")}
          />
        </section>

        <div className="-mx-4 h-2 bg-slate-100 dark:bg-slate-900" />

        {/* Rewards and extras */}
        <section className="space-y-3 py-4">
          <h2 className="text-[17px] font-semibold">Rewards &amp; extras</h2>
          {!userProposedAmount && offerAllowsCoins && (
            <CoinRedeemCard amount={grossTotal} purpose="order" value={coinRedemption} onChange={setCoinRedemption} disabled={isProcessing} />
          )}
          {!offerAllowsCoins && (
            <p className="rounded-xl bg-slate-100 px-4 py-3 text-[12px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              RozSewa Coins cannot be combined with this offer.
            </p>
          )}
          {walletCovers > 0 && (
            <CheckRow
              checked={useWallet}
              disabled={isProcessing}
              onChange={setUseWallet}
              icon={Wallet}
              title={`Use ₹${Math.round(walletCovers * 100) / 100} from your wallet`}
              sub={`Wallet balance ₹${walletBalance}`}
            />
          )}
          {paymentMode === "now" && (
            <CheckRow
              checked={contributeWelfare}
              onChange={setContributeWelfare}
              icon={ShieldCheck}
              title={`Give ₹${WELFARE_FUND_AMOUNT} to the RozSewa Welfare Fund`}
              sub="Added to this booking's payment · Anna Seva & Jeev Seva"
            />
          )}
        </section>

        <div className="-mx-4 h-2 bg-slate-100 dark:bg-slate-900" />

        {/* Pay using */}
        <section className="py-4">
          <h2 className="mb-1 text-[17px] font-semibold">Pay using</h2>
          {!providerDetails?.onlinePaymentDisabled && (
            <RadioRow
              checked={paymentMode === "now"}
              onClick={() => setPaymentMode("now")}
              title="Pay online"
              sub="UPI or card · you pay once a professional accepts"
            />
          )}
          {providerDetails?.onlinePaymentDisabled && (
            <p className="py-2 text-[12px] text-amber-600 dark:text-amber-400">Online payment is not available for this provider — you can pay after the service.</p>
          )}
          <RadioRow
            checked={paymentMode === "after"}
            onClick={() => setPaymentMode("after")}
            title="Pay after service"
            sub="Pay directly when the service is done"
          />
        </section>

        <div className="-mx-4 h-2 bg-slate-100 dark:bg-slate-900" />

        {/* Instructions */}
        <section className="py-4">
          <h2 className="mb-2 text-[17px] font-semibold">Instructions for the professional</h2>
          <textarea
            placeholder="Landmark, directions or anything they should know (optional)"
            rows={2}
            value={serviceNotes}
            maxLength={500}
            onChange={(e) => setServiceNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[14px] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 dark:border-slate-800 dark:bg-slate-900"
          />
        </section>
      </main>

      {/* Bottom: chosen address and slot, then the next step */}
      <div className="checkout-bottom-bar fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 md:static md:border-0 md:bg-transparent">
        <div className="mx-auto max-w-2xl space-y-1 px-4 pb-4 pt-2">
          {serviceLocation === "shop" ? (
            <SummaryLine icon={Briefcase} text="At the provider's shop · address shared after confirmation" />
          ) : selectedAddress ? (
            <SummaryLine icon={Home} text={`${selectedAddress.label} – ${selectedAddress.address}`} onEdit={() => setShowAddressModal(true)} />
          ) : null}
          {!needsSlot && <SummaryLine icon={Clock} text={slotLabel} onEdit={() => setSheet("slot")} />}
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={onPrimary}
            disabled={isProcessing}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-700 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-violet-800 disabled:opacity-70"
          >
            {isProcessing ? (<><Loader2 className="h-4 w-4 animate-spin" /> Processing…</>) : (
              <>{primaryLabel}{!needsAddress && !needsSlot && <span className="opacity-90">· ₹{shownTotal}</span>}</>
            )}
          </motion.button>
        </div>
      </div>

      {/* Slot sheet */}
      <Sheet
        open={sheet === "slot"}
        onClose={() => setSheet(null)}
        title="When should the professional arrive?"
        footer={
          <button
            type="button"
            disabled={!slotReady}
            onClick={() => setSheet(null)}
            className="w-full rounded-xl bg-violet-700 py-3.5 text-[15px] font-semibold text-white disabled:opacity-50"
          >
            Proceed to checkout
          </button>
        }
      >
        <div className="space-y-3">
          {EXPRESS_FEE > 0 && (
            <OptionCard selected={isExpress} onSelect={() => setIsExpress(true)}>
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                <Zap className="h-3 w-3" /> Instant
              </span>
              <p className="mt-1.5 text-[15px] font-medium">In about 45 mins</p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">Express fee +₹{EXPRESS_FEE}</p>
            </OptionCard>
          )}
          <OptionCard selected={!isExpress} onSelect={() => setIsExpress(false)}>
            <p className="text-[15px] font-medium">Schedule for later</p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">Select your preferred day &amp; time</p>
            {!isExpress && (
              <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-hide">
                  {dates.map((d, i) => (
                    <button
                      key={d.full}
                      type="button"
                      onClick={() => { setSelectedDate(d.full); setSelectedTime(""); }}
                      className={`flex min-w-[56px] shrink-0 flex-col items-center rounded-xl border px-2 py-2 ${selectedDate === d.full ? "border-violet-500 bg-violet-50 text-violet-800 dark:bg-violet-500/10 dark:text-violet-200" : "border-slate-200 dark:border-slate-700"}`}
                    >
                      <span className="text-[12px] text-slate-500 dark:text-slate-400">{i === 0 ? "Today" : d.day}</span>
                      <span className="text-[16px] font-semibold">{d.date}</span>
                    </button>
                  ))}
                </div>
                <p className="mb-2 mt-4 text-[14px] font-semibold">Select start time of service</p>
                {!selectedDate || availableSlots.length === 0 ? (
                  <p className="text-[12.5px] text-slate-500">{!selectedDate ? "Select a date to see available time slots." : "No time slots available for this date."}</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {availableSlots.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSelectedTime(t)}
                        className={`rounded-xl border py-2.5 text-[13px] ${selectedTime === t ? "border-violet-500 bg-violet-50 font-semibold text-violet-800 dark:bg-violet-500/10 dark:text-violet-200" : "border-slate-200 dark:border-slate-700"}`}
                      >
                        {t.replace(/^0/, "")}
                      </button>
                    ))}
                  </div>
                )}
                {nightChargeAmount > 0 && (
                  <p className="mt-3 flex items-center gap-1.5 text-[12px] text-indigo-500">
                    <Moon className="h-3.5 w-3.5" /> A night charge of ₹{nightChargeAmount} applies to this time.
                  </p>
                )}
              </div>
            )}
          </OptionCard>
        </div>
      </Sheet>

      {/* Coupon sheet */}
      <Sheet open={sheet === "coupon"} onClose={() => setSheet(null)} title="Coupons & offers">
        <div className="flex gap-2">
          <input
            type="text"
            value={coupon}
            onChange={(e) => setCoupon(e.target.value.toUpperCase())}
            placeholder="Enter coupon code"
            disabled={couponApplied}
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[14px] uppercase placeholder:normal-case placeholder:text-slate-400 focus:border-violet-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
          />
          {couponApplied ? (
            <button type="button" onClick={removeCoupon} className="rounded-xl px-4 text-[14px] font-semibold text-rose-600">Remove</button>
          ) : (
            <button type="button" onClick={applyCoupon} disabled={!coupon} className="rounded-xl px-4 text-[14px] font-semibold text-violet-700 disabled:opacity-40 dark:text-violet-300">Apply</button>
          )}
        </div>
        {couponApplied && appliedCouponData && (
          <p className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
            {appliedCouponData.code} applied · you save ₹{couponDiscount}
          </p>
        )}
        <button
          type="button"
          onClick={() => navigate("/offers")}
          className="mt-4 flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 text-left text-[14px] dark:border-slate-700"
        >
          See all available offers <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>
      </Sheet>

      {/* Make-an-offer sheet */}
      {!isSewakBooking && (
        <Sheet
          open={sheet === "offer"}
          onClose={() => setSheet(null)}
          title="Make an offer"
          footer={
            <button type="button" onClick={() => setSheet(null)} disabled={hasCustomOffer && isOfferInvalid} className="w-full rounded-xl bg-violet-700 py-3.5 text-[15px] font-semibold text-white disabled:opacity-50">
              Done
            </button>
          }
        >
          <p className="text-[13px] text-slate-500 dark:text-slate-400">Have a budget in mind? Propose your own price for this request.</p>
          <div className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-3.5 flex items-center text-[14px] font-semibold text-slate-500">₹</span>
              <input
                type="number"
                value={customerOffer}
                onChange={(e) => setCustomerOffer(e.target.value)}
                placeholder={`Price now ₹${subtotal}`}
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-8 pr-3 text-[14px] focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            {hasCustomOffer && (
              <button type="button" onClick={() => setCustomerOffer("")} className="rounded-xl px-4 text-[14px] font-semibold text-slate-600 dark:text-slate-300">Reset</button>
            )}
          </div>
          {hasCustomOffer && (
            <div className="mt-3 text-[13px]">
              {isOfferTooLow && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-600 dark:bg-red-950/60">That's too low. The lowest offer allowed is ₹{minAllowedOffer}.</p>}
              {isOfferTooHigh && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-600 dark:bg-red-950/60">Your offer can't be more than ₹{subtotal - couponDiscount} (price after coupon).</p>}
              {isOfferNegative && <p className="rounded-xl bg-red-50 px-3 py-2 text-red-600 dark:bg-red-950/60">Your offer can't be negative.</p>}
              {!isOfferInvalid && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Looks good — you save ₹{bargainDiscount} (total savings ₹{totalDiscount}).</p>}
            </div>
          )}
        </Sheet>
      )}

      {/* Bill summary sheet */}
      <Sheet
        open={sheet === "bill"}
        onClose={() => setSheet(null)}
        title="Bill summary"
        footer={
          <button type="button" onClick={() => setSheet(null)} className="w-full rounded-xl bg-violet-700 py-3.5 text-[15px] font-semibold text-white">
            Okay, got it
          </button>
        }
      >
        <div className="space-y-3 text-[14px]">
          <BillLine label={`Item total (${items.length} ${items.length === 1 ? "item" : "items"})`} value={`₹${subtotal}`} />
          {isExpress && <BillLine label="Express fee" value={`₹${EXPRESS_FEE}`} />}
          {distanceChargeConfig?.enabled && (
            <BillLine
              label={providerDetails ? "Travel charge" : "Estimated travel charge"}
              note={calculatedDistanceKm !== null && appliedDistanceConfig && providerDetails
                ? `${calculatedDistanceKm < 0.1 ? "<0.1" : calculatedDistanceKm.toFixed(1)} km${calculatedDistanceKm <= appliedDistanceConfig.baseDistance ? " · base fare" : ` · ${appliedDistanceConfig.baseDistance} km base + ₹${appliedDistanceConfig.extraFeePerKm}/km`}`
                : !providerDetails ? "Final amount set by the provider" : null}
              value={`₹${estimatedTravelCharge}`}
            />
          )}
          {nightChargeAmount > 0 && (
            <BillLine label="Night charge" note={`For times ${nightChargeConfig.startTime} – ${nightChargeConfig.endTime}`} value={`₹${nightChargeAmount}`} />
          )}
          {calculatedGstAmount > 0 && <BillLine label={`GST (${gstPercent}%)`} value={`₹${calculatedGstAmount}`} />}
          {platformFee > 0 && <BillLine label="Platform fee" value={`₹${platformFee}`} />}
          {couponApplied && <BillLine label="Coupon discount" value={`−₹${couponDiscount}`} tone="text-emerald-600" />}
          {bargainDiscount > 0 && <BillLine label="Your offer discount" value={`−₹${bargainDiscount}`} tone="text-emerald-600" />}
          {coinDiscount > 0 && <BillLine label={`RozSewa Coins (${coinRedemption.coins.toLocaleString("en-IN")})`} value={`−₹${coinDiscount}`} tone="text-emerald-600" />}
          {walletUsed > 0 && <BillLine label="Paid from wallet" value={`−₹${walletUsed}`} tone="text-emerald-600" />}
          {welfareFundAmount > 0 && <BillLine label="Welfare Fund" value={`+₹${welfareFundAmount}`} />}
          <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
            <BillLine label="Total bill" value={`₹${shownTotal}`} bold />
          </div>
          {totalDiscount > 0 && (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[13px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              You save ₹{totalDiscount} on this booking
            </p>
          )}
        </div>
      </Sheet>

      {/* ADDRESS SELECT MODAL */}
      <AnimatePresence>
        {showAddressModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-foreground/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className={`w-full max-w-md rounded-t-[32px] sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col transition-all duration-300 ${showNewAddressForm ? "h-full max-h-full sm:max-h-[90vh]" : "max-h-[85vh]"}`}
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-5 shrink-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Select address
                </h3>
                <button
                  onClick={() => {
                    setShowAddressModal(false);
                    setShowNewAddressForm(false);
                  }}
                  className="rounded-full p-2 hover:bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div
                className={`flex-1 min-h-0 p-5 overflow-y-auto ${showNewAddressForm ? "flex flex-col" : "space-y-3"}`}
              >
                {!showNewAddressForm &&
                  addresses.map((addr) => (
                    <button
                      key={addr._id}
                      onClick={() => {
                        setSelectedAddress(addr);
                        setShowAddressModal(false);
                      }}
                      className={`w-full flex items-center gap-4 rounded-[20px] border-2 p-4 text-left transition-all ${selectedAddress?._id === addr._id
                          ? "border-blue-600 bg-blue-50 dark:bg-blue-900/20 shadow-md shadow-blue-600/5"
                          : "border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:bg-slate-900 hover:border-slate-200 dark:border-slate-700/80"
                        }`}
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[20px] bg-slate-100 dark:bg-slate-900">
                        {addr.icon === "office" ? (
                          <Briefcase className="h-6 w-6 text-slate-900 dark:text-white" />
                        ) : (
                          <Home className="h-6 w-6 text-slate-900 dark:text-white" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 pr-4">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {addr.label}
                        </p>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate leading-relaxed">
                          {addr.address}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {selectedAddress?._id === addr._id && (
                          <div className="rounded-full bg-blue-100 dark:bg-blue-900/40 p-1">
                            <Check className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          </div>
                        )}
                        <button
                          onClick={(e) => handleDeleteAddress(e, addr._id)}
                          className="p-2 rounded-full text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/30 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </button>
                  ))}

                {!showNewAddressForm ? (
                  <button onClick={() => setShowNewAddressForm(true)}
                    className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl border-2 border-dashed border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer mt-2">
                    <Plus className="h-4 w-4" /> Add New Address
                  </button>
                ) : (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex-1 flex flex-col min-h-0 space-y-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 p-4 sm:p-5 mt-0">
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">New Address</h4>

                    {isLoaded && (
                      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex-1 relative min-h-[180px]">
                        <GoogleMap
                          mapContainerStyle={{ width: "100%", height: "100%" }}
                          center={
                            newAddress.location
                              ? {
                                lat: newAddress.location.coordinates[1],
                                lng: newAddress.location.coordinates[0],
                              }
                              : center
                          }
                          zoom={15}
                          onClick={onMapClick}
                          options={{
                            disableDefaultUI: true,
                            zoomControl: false,
                          }}
                        >
                          {newAddress.location && (
                            <MarkerF
                              position={{
                                lat: newAddress.location.coordinates[1],
                                lng: newAddress.location.coordinates[0],
                              }}
                            />
                          )}
                        </GoogleMap>
                        <div className="absolute top-2 left-2 right-2">
                          <p className="bg-white/90 dark:bg-slate-900/90 backdrop-blur text-[10px] font-bold text-slate-700 dark:text-slate-200 text-center py-1.5 rounded-xl shadow-sm border border-slate-200/50 dark:border-slate-800/50">
                            Tap on map to pin exact service location
                          </p>
                        </div>
                      </div>
                    )}

                    <input
                      type="text"
                      placeholder="Label (e.g. Home, Office)"
                      value={newAddress.label}
                      onChange={(e) =>
                        setNewAddress((prev) => ({
                          ...prev,
                          label: e.target.value,
                        }))
                      }
                      className="w-full rounded-[16px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-4 py-3.5 text-sm font-bold focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-all"
                    />
                    <div className="relative">
                      {isLoaded ? (
                        <Autocomplete
                          onLoad={onLoadAutocomplete}
                          onPlaceChanged={onPlaceChanged}
                        >
                          <input
                            type="text"
                            placeholder={
                              isFetchingLocation
                                ? "Detecting location..."
                                : "Search places or type full address"
                            }
                            value={newAddress.address}
                            onChange={(e) =>
                              setNewAddress((prev) => ({
                                ...prev,
                                address: e.target.value,
                              }))
                            }
                            disabled={isFetchingLocation}
                            className="w-full rounded-[16px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 pr-12 text-sm font-medium focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-all disabled:opacity-70"
                          />
                        </Autocomplete>
                      ) : (
                        <input
                          type="text"
                          placeholder={
                            isFetchingLocation
                              ? "Detecting location..."
                              : "Search places or type full address"
                          }
                          value={newAddress.address}
                          onChange={(e) =>
                            setNewAddress((prev) => ({
                              ...prev,
                              address: e.target.value,
                            }))
                          }
                          disabled={isFetchingLocation}
                          className="w-full rounded-[16px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 pr-12 text-sm font-medium focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 transition-all disabled:opacity-70"
                        />
                      )}
                      <button
                        type="button"
                        onClick={handleDetectLocation}
                        className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:bg-blue-900/40 transition-colors"
                        title="Detect location"
                      >
                        <Navigation
                          className={`h-4 w-4 ${isFetchingLocation ? "animate-pulse" : ""}`}
                        />
                      </button>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={() => setShowNewAddressForm(false)}
                        className="flex-1 rounded-[16px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 py-3.5 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:bg-slate-900 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSaveNewAddress}
                        className="flex-1 rounded-[16px] bg-blue-600 py-3.5 text-xs font-bold text-white shadow-sm transition-all hover:shadow-md"
                      >
                        Save and continue
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Checkout;
