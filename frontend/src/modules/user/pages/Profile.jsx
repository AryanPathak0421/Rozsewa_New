import { useState, useEffect } from "react";
import { useScrollLock } from "@/lib/scrollLock";
import { motion, AnimatePresence } from "framer-motion";
import { User, MapPin, Phone, Mail, ChevronRight, Wallet, Star, Clock, Settings, LogOut, Bell, Shield, Gift, Heart, HelpCircle, Edit3, X, Save, Crown, MessageCircle, ShoppingBag, Loader2, Trash2, Coins, Zap, Share, SquarePlus, ArrowLeft, ClipboardList, Headphones, Moon, Languages, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { LANGUAGES, getLanguage, setLanguage, LANGUAGE_EVENT } from "@/lib/language";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import { validateEmail, sanitizeEmail } from "@/lib/emailValidation";
import { validatePhone, sanitizePhone } from "@/lib/phoneValidation";
import { validateName, sanitizeName, sanitizeNameOnChange } from "@/lib/nameValidation";
import { useConfirm } from "@/hooks/useConfirm";

const menuItems = [
  { icon: Wallet, label: "My Wallet", desc: "Balance & transactions", path: "/wallet" },
  { icon: Coins, label: "RozSewa Coins", desc: "Rewards & referrals", path: "/coins" },
  { icon: Zap, label: "Insta Work", desc: "Book a worker instantly", path: "/insta-work" },
  { icon: Clock, label: "My Bookings", desc: "View booking history", path: "/my-bookings" },
  { icon: Heart, label: "Favorites", desc: "Saved providers", path: "/favorites" },
  { icon: ShoppingBag, label: "My Bazaar Ads", desc: "Ads you have posted", path: "/my-bazaar-ads" },
  { icon: Gift, label: "Benefit Policy", desc: "Your privileges & requests", path: "/benefits" },
  { icon: MapPin, label: "Saved Addresses", desc: "Home, Office & more", path: "/addresses" },
  { icon: Bell, label: "Notifications", desc: "Manage alerts", path: "/notifications" },
  { icon: HelpCircle, label: "Help & Support", desc: "FAQs & tickets", path: "/help-support" },
  { icon: Shield, label: "Privacy Policy", desc: "How we protect your data", path: "/privacy" },
  { icon: Edit3, label: "Terms & Conditions", desc: "Platform usage rules", path: "/terms" },
];

const Profile = () => {
  const navigate = useNavigate();
  const { user, logout, syncFCMToken } = useAuth();
  const { toast } = useToast();
  const confirm = useConfirm();
  const { isDark, toggleTheme } = useTheme();
  const [showLang, setShowLang] = useState(false);
  const [lang, setLang] = useState(getLanguage);
  useEffect(() => {
    const onLang = (e) => setLang(e.detail || getLanguage());
    window.addEventListener(LANGUAGE_EVENT, onLang);
    return () => window.removeEventListener(LANGUAGE_EVENT, onLang);
  }, []);
  const currentLang = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const chooseLang = (code) => {
    setShowLang(false);
    if (code !== lang) setLanguage(code);
  };
  const [testingNotification, setTestingNotification] = useState(false);

  // iOS Safari only grants the Web Push API to a site installed to the Home
  // Screen (iOS 16.4+) — a plain Safari tab can never get a push token, no
  // matter what the backend sends. There's no programmatic install prompt
  // like Android's; the only fix is telling the person how to do it.
  const isIOSNotInstalled = (() => {
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS reports as Mac
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    return isIOS && !isStandalone;
  })();

  const handleTestNotification = async () => {
    setTestingNotification(true);
    try {
      if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
        await Notification.requestPermission();
      }
      if ('Notification' in window && Notification.permission === 'denied') {
        toast({ title: "Notifications Blocked", description: "Please enable notifications for this site in your browser settings, then try again.", variant: "destructive" });
        return;
      }
      await syncFCMToken();
      const { data } = await API.post("/notifications/fcm-tokens/test");
      toast({
        title: data?.delivered ? "Test Notification Sent" : "Notification not delivered",
        description: `${data?.summary || "You should receive a push notification shortly."} (Devices — app: ${data?.devices?.app ?? 0}, web: ${data?.devices?.web ?? 0})`,
        variant: data?.delivered ? "default" : "destructive",
      });
    } catch (err) {
      toast({ title: "Test Failed", description: err.response?.data?.message || "Could not send test notification.", variant: "destructive" });
    } finally {
      setTestingNotification(false);
    }
  };
  
  const [profile, setProfile] = useState({
    name: user?.name || "",
    phone: user?.mobile || "",
    email: user?.email || "",
    avatar: user?.avatar || null
  });

  const [showEdit, setShowEdit] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // The delete button stays off until the customer ticks that they understand.
  const [deleteAck, setDeleteAck] = useState(false);
  const [editForm, setEditForm] = useState(profile);
  const [isSaving, setIsSaving] = useState(false);
  const [offerRequests, setOfferRequests] = useState([]);
  const [offersLoading, setOffersLoading] = useState(true);
  const [activeOfferTab, setActiveOfferTab] = useState('received'); // 'received' or 'sent'

  useScrollLock(showEdit);

  // Sync profile when user context updates
  useEffect(() => {
    if (user) {
      setProfile({
        name: user.name,
        phone: user.mobile,
        email: user.email,
        avatar: user.avatar
      });
      setEditForm({
        name: user.name,
        phone: user.mobile,
        email: user.email,
        avatar: user.avatar
      });
    }
  }, [user]);

  useEffect(() => {
    const fetchOfferRequests = async () => {
      try {
        setOffersLoading(true);
        const res = await API.get('/bazaar/user-offers'); // Fetch BOTH incoming and outgoing offers
        if (res.data.success) setOfferRequests(res.data.data);
      } catch (e) {
        // silently fail
      } finally {
        setOffersLoading(false);
      }
    };
    fetchOfferRequests();
  }, []);

  const [bookingCount, setBookingCount] = useState(null);
  useEffect(() => {
    API.get("/bookings?limit=1")
      .then((res) => setBookingCount(Number(res.headers["x-total-count"] ?? res.data?.length) || 0))
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    const ok = await confirm("Are you sure you want to sign out?", { title: "Sign Out", confirmLabel: "Sign Out", destructive: true });
    if (!ok) return;
    logout();
    navigate("/login");
  };

  const handleDeleteAccount = async () => {
    try {
      setIsSaving(true);
      await API.delete("/auth/profile");
      toast({ title: "Account Deleted", description: "Your account has been deleted successfully." });
      logout();
      navigate("/login");
    } catch (err) {
      toast({ title: "Delete Failed", description: err.response?.data?.message || "Something went wrong", variant: "destructive" });
      setIsSaving(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const sanitizedName = sanitizeName(editForm.name);
    const nameValidation = validateName(sanitizedName);
    if (!nameValidation.isValid) {
      toast({ title: "Invalid Name", description: nameValidation.message, variant: "destructive" });
      return;
    }
    const updatedForm = { ...editForm, name: sanitizedName };

    if (updatedForm.email && !validateEmail(updatedForm.email)) {
      toast({ title: "Invalid Email", description: "Please enter a valid email address.", variant: "destructive" });
      return;
    }
    const phoneValidation = validatePhone(updatedForm.phone);
    if (!phoneValidation.isValid) {
      toast({ title: "Invalid Mobile", description: phoneValidation.message, variant: "destructive" });
      return;
    }
    setIsSaving(true);
    try {
      const res = await API.put("/auth/profile", {
        name: updatedForm.name,
        email: updatedForm.email,
        mobile: updatedForm.phone,
        avatar: updatedForm.avatar,
        location: updatedForm.location
      });
      setProfile(updatedForm);
      toast({ title: "Profile Updated Successfully" });
      setShowEdit(false);
    } catch (err) {
      toast({ title: "Update Failed", description: err.response?.data?.message || "Something went wrong", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (file) {
      setIsSaving(true);
      try {
        const { compressImage } = await import('@/lib/imageCompression');
        const compressedFile = await compressImage(file, 800, 800, 0.7);
        
        const formData = new FormData();
        formData.append("image", compressedFile);
        const { data } = await API.post("/upload", formData, {
          headers: { "Content-Type": "multipart/form-data" }
        });
        setEditForm({ ...editForm, avatar: data.url });
        toast({ title: "Image Uploaded", description: "Profile photo updated. Click Save to confirm." });
      } catch (err) {
        toast({ title: "Upload Failed", description: "Could not upload image.", variant: "destructive" });
      } finally {
        setIsSaving(false);
      }
    }
  };

  const isIncomplete = !profile.name || !profile.email;
  const openEdit = () => { setEditForm(profile); setShowEdit(true); };
  const phoneLabel = profile.phone ? `+91 ${profile.phone}` : "No phone added";

  const quickTiles = [
    { icon: ClipboardList, label: "My bookings", sub: bookingCount ? `${bookingCount} total` : null, path: "/my-bookings", tint: "text-amber-600" },
    { icon: Heart, label: "Favorites", sub: null, path: "/favorites", tint: "text-rose-600" },
    { icon: Headphones, label: "Help & support", sub: null, path: "/help-support", tint: "text-emerald-600" },
  ];

  // My Bookings, Favorites and Help & Support live in the tiles above, so the list
  // carries everything else.
  const listItems = menuItems.filter((m) => !["/my-bookings", "/help-support", "/favorites"].includes(m.path));

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-24 selection:bg-blue-200">
      <div className="hidden md:block"><TopNav /></div>

      {/* Mobile: plain back bar, like UC */}
      <div className="md:hidden sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur px-2 h-14 flex items-center">
        <button onClick={() => navigate(-1)} aria-label="Back" className="h-10 w-10 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800">
          <ArrowLeft className="h-5 w-5 text-slate-900 dark:text-white" />
        </button>
      </div>

      <main className="container max-w-2xl px-4 pt-2 md:pt-8">
        {/* Header: status chip + name + phone */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-5">
          {isIncomplete && (
            <span className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-red-50 dark:bg-red-500/10 px-2 py-1 text-[12px] font-semibold text-red-600 dark:text-red-400">
              <span className="h-2 w-2 rounded-full bg-red-500" /> Incomplete profile
            </span>
          )}
          <div className="flex items-start gap-3">
            {profile.avatar && !profile.avatar.startsWith("blob:") && (
              <img src={profile.avatar} alt="" className="h-12 w-12 rounded-full object-cover border border-slate-200 dark:border-slate-700" />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">{profile.name || "Guest User"}</h1>
              <p className="mt-0.5 text-[14px] text-slate-600 dark:text-slate-400">{phoneLabel}</p>
              {profile.email && <p className="text-[13px] text-slate-500 dark:text-slate-500 truncate">{profile.email}</p>}
            </div>
            <button onClick={openEdit}
              className="mt-1 shrink-0 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[13px] font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
              {isIncomplete ? "Complete" : "Edit"}
            </button>
          </div>
        </motion.div>

        {/* Quick tiles */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          {quickTiles.map((t) => (
            <button key={t.label} onClick={() => navigate(t.path)}
              className="flex flex-col items-start gap-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)] hover:shadow-md transition-shadow">
              <t.icon className={`h-7 w-7 ${t.tint}`} strokeWidth={1.75} />
              <span className="text-[13px] font-semibold leading-tight text-slate-900 dark:text-white">
                {t.label}
                {t.sub && <span className="block text-[11px] font-medium text-slate-500 mt-0.5">{t.sub}</span>}
              </span>
            </button>
          ))}
        </div>

        {/* Refer & earn */}
        <button onClick={() => navigate("/refer-earn")}
          className="w-full mb-6 flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)] hover:shadow-md transition-shadow">
          <div className="h-11 w-11 shrink-0 rounded-xl bg-violet-50 dark:bg-violet-500/10 flex items-center justify-center">
            <Gift className="h-6 w-6 text-violet-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white">Refer &amp; earn</p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-snug">Invite friends and earn RozSewa Coins</p>
          </div>
          <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
        </button>

        {/* Menu list — flat rows */}
        <div className="mb-6">
          {listItems.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.label} onClick={() => item.path && navigate(item.path)}
                className="flex w-full items-center gap-4 py-3.5 text-left group">
                <Icon className="h-5 w-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
                <span className="flex-1 text-[15px] text-slate-900 dark:text-white md:group-hover:text-blue-600 transition-colors">{item.label}</span>
                <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
              </button>
            );
          })}

          {/* Language */}
          <button
            type="button"
            onClick={() => setShowLang(true)}
            className="flex w-full items-center gap-4 py-3.5 text-left"
          >
            <Languages className="h-5 w-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
            <span className="flex-1 text-[15px] text-slate-900 dark:text-white">Language</span>
            <span data-no-translate className="text-[14px] text-slate-500 dark:text-slate-400">{currentLang.native}</span>
            <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
          </button>

          {/* Dark mode on/off */}
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={toggleTheme}
            className="flex w-full items-center gap-4 py-3.5 text-left"
          >
            <Moon className="h-5 w-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
            <span className="flex-1 text-[15px] text-slate-900 dark:text-white">Dark mode</span>
            <span
              aria-hidden="true"
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${isDark ? "bg-blue-600" : "bg-slate-300"}`}
            >
              <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${isDark ? "translate-x-[22px]" : "translate-x-0.5"}`} />
            </span>
          </button>
        </div>

        {/* Delete account — its own section, set apart from everyday settings */}
        <section className="mb-6" aria-labelledby="danger-zone-title">
          <h2 id="danger-zone-title" className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Account</h2>
          <button type="button" onClick={() => { setDeleteAck(false); setShowDeleteConfirm(true); }} disabled={isSaving}
            data-delete-account
            className="flex w-full items-center gap-3.5 rounded-2xl border border-red-100 bg-red-50/60 px-4 py-3.5 text-left transition-colors hover:bg-red-50 disabled:opacity-50 dark:border-red-500/20 dark:bg-red-500/5 dark:hover:bg-red-500/10">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-red-600 shadow-sm dark:bg-slate-900 dark:text-red-400">
              <Trash2 className="h-5 w-5" strokeWidth={1.9} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-red-600 dark:text-red-400">Delete account</span>
              <span className="block text-[12.5px] text-slate-500 dark:text-slate-400">Permanently remove your account and data</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-red-300 dark:text-red-500/60" />
          </button>
        </section>

        {/* Bazaar Chat Requests Section */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-orange-500" />
              <h2 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">Bazaar Chat Requests</h2>
            </div>
            {offerRequests.length > 0 && (() => {
              const currentUserId = user?._id || user?.id || user?.user?._id || user?.user?.id;
              const getOfferUserId = (entity) => entity?._id || entity?.id || entity;
              
              const receivedCount = offerRequests.filter(o => getOfferUserId(o.sellerId) === currentUserId).length;
              const sentCount = offerRequests.filter(o => getOfferUserId(o.buyerId) === currentUserId).length;
              return (
                <div className="flex items-center gap-1.5">
                  {receivedCount > 0 && (
                    <span className="text-[10px] font-black bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full">
                      {receivedCount} received
                    </span>
                  )}
                  {sentCount > 0 && (
                    <span className="text-[10px] font-black bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full">
                      {sentCount} sent
                    </span>
                  )}
                </div>
              );
            })()}
          </div>

          {offersLoading ? (
            <div className="flex justify-center py-6 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            </div>
          ) : (
            <>
              {offerRequests.length > 0 && (
                <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl mb-4">
                  <button 
                    onClick={() => setActiveOfferTab('received')}
                    className={`flex-1 py-2 text-[13px] font-bold rounded-lg transition-all ${activeOfferTab === 'received' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                  >
                    Received
                  </button>
                  <button 
                    onClick={() => setActiveOfferTab('sent')}
                    className={`flex-1 py-2 text-[13px] font-bold rounded-lg transition-all ${activeOfferTab === 'sent' ? 'bg-white dark:bg-slate-700 text-orange-600 dark:text-orange-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                  >
                    Sent
                  </button>
                </div>
              )}

              {offerRequests.filter(offer => {
                const currentUserId = user?._id || user?.id || user?.user?._id || user?.user?.id;
                const getOfferUserId = (entity) => entity?._id || entity?.id || entity;
                return activeOfferTab === 'sent' ? getOfferUserId(offer.buyerId) === currentUserId : getOfferUserId(offer.sellerId) === currentUserId;
              }).length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 px-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 border-dashed text-center">
                  <ShoppingBag className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-[13px] font-bold text-slate-600 dark:text-slate-400">No {activeOfferTab} requests yet</p>
                  <p className="text-[11px] text-slate-400 mt-1">When someone makes an offer on your items, or you make an offer, it will appear here.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {offerRequests.filter(offer => {
                    const currentUserId = user?._id || user?.id || user?.user?._id || user?.user?.id;
                    const getOfferUserId = (entity) => entity?._id || entity?.id || entity;
                    return activeOfferTab === 'sent' ? getOfferUserId(offer.buyerId) === currentUserId : getOfferUserId(offer.sellerId) === currentUserId;
                  }).map((offer, i) => {
                  const statusColors = {
                    pending: 'bg-blue-100 text-blue-700',
                    countered: 'bg-orange-100 text-orange-700',
                    deal_locked: 'bg-green-100 text-green-700',
                    rejected: 'bg-red-100 text-red-700',
                    accepted: 'bg-green-100 text-green-700',
                  };
                  const statusLabels = {
                    pending: '⏳ Pending',
                    countered: '↔ Countered',
                    deal_locked: '🔒 Deal Locked',
                    rejected: '✗ Rejected',
                    accepted: '✓ Accepted',
                  };
                  
                  const isOutgoing = offer.buyerId?._id === user?._id;
                  const personName = isOutgoing ? offer.sellerId?.name : offer.buyerId?.name;
                  const personInitial = personName ? personName.charAt(0) : (isOutgoing ? 'S' : 'B');
                  const roleLabel = isOutgoing ? 'Seller' : 'Buyer';

                  return (
                    <motion.button
                      key={offer._id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.04 }}
                      onClick={() => navigate(`/bazaar/${offer.adId?._id}/offer?offerId=${offer._id}`)}
                      className="w-full flex items-center gap-3 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-sm hover:shadow-md hover:border-orange-300 transition-all text-left relative overflow-hidden"
                    >
                      {/* Indicator for outgoing/incoming */}
                      <div className={`absolute left-0 top-0 bottom-0 w-1 ${isOutgoing ? 'bg-orange-400' : 'bg-blue-400'}`}></div>
                      
                      {/* Ad image */}
                      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-700 overflow-hidden shrink-0 border border-slate-200 dark:border-slate-600 ml-1">
                        {offer.adId?.images?.[0] ? (
                          <img src={offer.adId.images[0]} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <ShoppingBag className="w-5 h-5 text-slate-300 m-3.5" />
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${isOutgoing ? 'bg-orange-100' : 'bg-blue-100'}`}>
                            <span className={`text-[8px] font-black ${isOutgoing ? 'text-orange-600' : 'text-blue-600'}`}>{personInitial}</span>
                          </div>
                          <p className="text-[13px] font-black text-slate-900 dark:text-white truncate">
                            {personName || roleLabel}
                          </p>
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold truncate ml-5">
                          {offer.adId?.title || 'Product'}
                        </p>
                      </div>

                      {/* Right side */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <p className="text-sm font-black text-orange-500">₹{offer.currentOfferAmount?.toLocaleString('en-IN') || '—'}</p>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${statusColors[offer.status] || 'bg-slate-100 text-slate-500'}`}>
                          {statusLabels[offer.status] || offer.status}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
            </>
          )}
        </motion.div>

        {/* iOS Home Screen install notice — Safari cannot receive push at all otherwise */}
        {isIOSNotInstalled && (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-900/10 p-4 flex items-start gap-3 mb-4">
            <div className="h-9 w-9 shrink-0 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <SquarePlus className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="flex flex-col text-left">
              <span className="text-[14px] font-semibold text-slate-900 dark:text-white">Add RozSewa to your Home Screen</span>
              <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-0.5">
                iPhone only allows notifications for apps added to your Home Screen. Tap <Share className="inline h-3.5 w-3.5 -mt-0.5" /> Share in Safari, then "Add to Home Screen" — open RozSewa from there to enable Push Notifications.
              </p>
            </div>
          </div>
        )}

        {/* Push Notifications */}
        <div className="flex items-center gap-4 py-3.5 mb-6 border-t border-slate-100 dark:border-slate-800">
          <Bell className="h-5 w-5 text-slate-700 dark:text-slate-300 shrink-0" strokeWidth={1.75} />
          <div className="flex-1 min-w-0">
            <p className="text-[15px] text-slate-900 dark:text-white">Push notifications</p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">Send a test push to this device</p>
          </div>
          <button
            onClick={handleTestNotification}
            disabled={testingNotification || isIOSNotInstalled}
            className="shrink-0 flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-[13px] font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            {testingNotification && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {testingNotification ? "Sending…" : "Send test"}
          </button>
        </div>

        {/* Logout — outlined, like UC */}
        <motion.button whileTap={{ scale: 0.98 }} onClick={handleLogout}
          className="flex w-full items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-3.5 text-[15px] font-semibold text-red-600 dark:text-red-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
          Logout
        </motion.button>
      </main>
      <BottomNav />

      {/* Language picker — bottom sheet */}
      <AnimatePresence>
        {showLang && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowLang(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-4">
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              data-no-translate
              role="dialog" aria-label="Choose language"
              className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl pb-6">
              <div className="flex items-center justify-between px-5 pt-5 pb-2">
                <h3 className="text-[18px] font-semibold text-slate-900 dark:text-white">Choose language</h3>
                <button onClick={() => setShowLang(false)} aria-label="Close" className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="max-h-[60vh] overflow-y-auto px-2">
                {LANGUAGES.map((l) => (
                  <button key={l.code} type="button" onClick={() => chooseLang(l.code)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span className={`text-[15px] ${lang === l.code ? "font-semibold text-blue-600 dark:text-blue-400" : "text-slate-900 dark:text-white"}`}>
                      {l.native}
                      {l.code !== "en" && <span className="ml-2 text-[13px] font-normal text-slate-500">{l.label}</span>}
                    </span>
                    {lang === l.code && <Check className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Profile Modal */}
      <AnimatePresence>
        {showEdit && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => !isSaving && setShowEdit(false)}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={e => e.stopPropagation()}
              role="dialog" aria-modal="true" aria-labelledby="edit-profile-title"
              className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl">
              <div className="flex items-center justify-between px-5 pb-2 pt-5">
                <h3 id="edit-profile-title" className="text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">Edit profile</h3>
                <button type="button" onClick={() => setShowEdit(false)} aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleSaveProfile} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-5 pt-2">
                  {/* Photo */}
                  <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-950">
                    <div className="relative shrink-0">
                      <div className="h-[72px] w-[72px] overflow-hidden rounded-full bg-white ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                        {isSaving ? (
                          <div className="flex h-full w-full items-center justify-center">
                            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                          </div>
                        ) : editForm.avatar && !editForm.avatar.startsWith('blob:') ? (
                          <img src={editForm.avatar} className="h-full w-full object-cover" alt="Avatar" />
                        ) : (
                          <User className="h-full w-full p-4 text-slate-400" />
                        )}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] font-semibold text-slate-900 dark:text-white">Profile photo</p>
                      <p className="text-[12.5px] text-slate-500 dark:text-slate-400">JPG or PNG, a clear photo of you</p>
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800">
                        <Edit3 className="h-3.5 w-3.5" /> Change photo
                        <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ep-name" className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">Full name</label>
                    <input id="ep-name" type="text" autoComplete="name" placeholder="Your name" value={editForm.name} onChange={e => { const val = sanitizeNameOnChange(e.target.value); setEditForm(f => ({ ...f, name: val })); }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                  </div>
                  <div>
                    <label htmlFor="ep-phone" className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">Mobile number</label>
                    <div className="flex">
                      <span className="flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3 text-[15px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">+91</span>
                      <input id="ep-phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" value={editForm.phone} onChange={e => {
                        const sanitized = sanitizePhone(e.target.value);
                        setEditForm(f => ({ ...f, phone: sanitized }));
                      }}
                        maxLength="10"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white rounded-l-none" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="ep-email" className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-300">Email address</label>
                    <input id="ep-email" type="email" autoComplete="email" placeholder="you@example.com" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: sanitizeEmail(e.target.value) }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                  </div>

                  {/* Service location */}
                  <button
                    type="button"
                    onClick={() => {
                      if ("geolocation" in navigator) {
                        navigator.geolocation.getCurrentPosition(async (pos) => {
                          const { latitude, longitude } = pos.coords;
                          setEditForm(f => ({ ...f, location: { type: 'Point', coordinates: [longitude, latitude] } }));
                          toast({ title: "Coordinates Detected", description: "Save profile to update service location." });
                        });
                      }
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 text-left transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                      <MapPin className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-medium text-slate-900 dark:text-white">Update service location</span>
                      <span className="block text-[12.5px] text-slate-500 dark:text-slate-400">
                        {editForm.location?.coordinates?.length === 2 ? "Location set. Save to keep it" : "Use your phone's current location"}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                  </button>
                </div>

                <div className="flex gap-2.5 border-t border-slate-100 p-4 dark:border-slate-800">
                  <button type="button" onClick={() => setShowEdit(false)} disabled={isSaving}
                    className="h-12 flex-1 rounded-xl border border-slate-300 text-[14.5px] font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
                    Cancel
                  </button>
                  <motion.button whileTap={{ scale: 0.98 }} type="submit" disabled={isSaving}
                    className="flex h-12 flex-[1.6] items-center justify-center gap-2 rounded-xl bg-blue-600 text-[14.5px] font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60">
                    {isSaving ? <Loader2 className="h-5 w-5 animate-spin" /> : "Save changes"}
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Account Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => !isSaving && setShowDeleteConfirm(false)}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-4">
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={e => e.stopPropagation()}
              role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-desc"
              className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-6 shadow-2xl dark:bg-slate-900 sm:rounded-3xl">
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700 sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 ring-8 ring-red-50/50 dark:bg-red-500/10 dark:ring-red-500/5">
                  <Trash2 className="h-6 w-6 text-red-600 dark:text-red-400" />
                </div>
                <button type="button" onClick={() => setShowDeleteConfirm(false)} disabled={isSaving} aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <h3 id="delete-title" className="mt-4 text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">Are you sure you want to delete your account?</h3>
              <p id="delete-desc" className="mt-1.5 text-[13.5px] text-slate-500 dark:text-slate-400">
                This can't be undone. Once deleted, you will lose:
              </p>

              <ul className="mt-3 space-y-2 rounded-2xl bg-slate-50 p-3.5 text-[13.5px] text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                {[
                  "Your profile, saved addresses and favourites",
                  "Your booking history and invoices",
                  "Your wallet balance, coins and referral rewards",
                  "Your Bazaar ads and chats",
                ].map(item => (
                  <li key={item} className="flex items-start gap-2.5">
                    <X className="mt-0.5 h-4 w-4 shrink-0 text-red-500" strokeWidth={2.5} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <input type="checkbox" checked={deleteAck} onChange={e => setDeleteAck(e.target.checked)} disabled={isSaving}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-red-600" />
                <span className="text-[13px] text-slate-700 dark:text-slate-300">I understand that my account and data will be deleted permanently.</span>
              </label>

              <div className="mt-5 flex gap-2.5">
                <button type="button" onClick={() => setShowDeleteConfirm(false)} disabled={isSaving}
                  className="flex-1 rounded-xl border border-slate-300 py-3 text-[14.5px] font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
                  Keep my account
                </button>
                <button type="button" onClick={handleDeleteAccount} disabled={isSaving || !deleteAck}
                  className="flex flex-1 items-center justify-center rounded-xl bg-red-600 py-3 text-[14.5px] font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40">
                  {isSaving ? <Loader2 className="h-5 w-5 animate-spin" /> : "Delete account"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Profile;
