import { motion } from "framer-motion";
import { ArrowLeft, Bell, Sun, Moon, Clock, Wallet, Coins, Zap } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useState, useEffect } from "react";
import API from "@/lib/api";
import LanguageSwitcher from "@/components/LanguageSwitcher";

// What each screen is called in the bar; a page can pass its own `title`.
const TITLES = {
  "/provider/profile": "Profile",
  "/provider/bookings": "Bookings",
  "/provider/staff": "Staff",
  "/provider/earnings": "Earnings",
  "/provider/services": "Services",
  "/provider/skill-sessions": "Skill sessions",
  "/provider/kit-store": "Starter kits",
  "/provider/availability": "Availability",
  "/provider/documents": "Documents",
  "/provider/reviews": "Reviews",
  "/provider/99card": "Registration plan",
  "/provider/benefit-policy": "Benefit policy",
  "/provider/manage": "Manage your business",
  "/provider/settings": "Settings",
  "/provider/support": "Help & support",
  "/provider/auth/support": "Help & support",
  "/provider/notifications": "Notifications",
  "/provider/wallet": "Wallet",
  "/provider/coins": "RozSewa Coins",
  "/provider/insta-work": "Insta Work",
  "/provider/subscriptions": "Subscription plans",
  "/provider/leads": "Leads",
  "/provider/banner-promotions": "Banner promotions",
  "/provider/offers": "Offers",
};

/**
 * Partner / Sewak header, in the customer app's style. On the dashboard: the
 * shop's name and the icon buttons. On every other screen: a back arrow and
 * the screen's name. `onBack` replaces the usual step back to the dashboard.
 */
const ProviderTopNav = ({ title, onBack }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [unreadCount, setUnreadCount] = useState(0);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [walletBalance, setWalletBalance] = useState(null);
  const [walletFlash, setWalletFlash] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchUnread = async () => {
      try {
        const { data } = await API.get("/notifications/unread-count");
        setUnreadCount(data?.unreadCount || 0);
      } catch {}
    };

    const fetchWalletBalance = async () => {
      try {
        const { data } = await API.get("/wallet");
        const newBal = data?.availableBalance ?? data?.balance ?? null;
        setWalletBalance(prev => {
          if (prev !== null && prev !== newBal) {
            setWalletFlash(true);
            setTimeout(() => setWalletFlash(false), 800);
          }
          return newBal;
        });
      } catch {}
    };

    fetchUnread();
    fetchWalletBalance();

    const handleNewNotif = () => {
      fetchUnread();
      fetchWalletBalance();
    };
    const handleWalletUpdate = () => {
      fetchWalletBalance();
    };
    const handleFocus = () => { fetchUnread(); fetchWalletBalance(); };
    window.addEventListener('NEW_NOTIFICATION', handleNewNotif);
    window.addEventListener('NOTIFICATIONS_UPDATED', fetchUnread);
    window.addEventListener('WALLET_UPDATED', handleWalletUpdate);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('NEW_NOTIFICATION', handleNewNotif);
      window.removeEventListener('NOTIFICATIONS_UPDATED', fetchUnread);
      window.removeEventListener('WALLET_UPDATED', handleWalletUpdate);
      window.removeEventListener('focus', handleFocus);
    };
  }, [user, location.pathname]);

  const showFull = !((user?.role === 'sewak' || user?.providerCategory === 'sewak') ? !user?.kycVerified : user?.status !== 'verified');
  const isHome = /^\/provider\/?$/.test(location.pathname);
  const pageTitle = title || TITLES[location.pathname.replace(/\/$/, "")] || "Partner";
  const shopName = user?.shopName || user?.ownerName || user?.name || "Partner";
  // One look for every icon button; each keeps only a touch of colour on its icon.
  const iconBtn = "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
  const initial = shopName.trim().charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur dark:bg-slate-950/95 md:border-b md:border-slate-200 md:dark:border-slate-800">
      <div className={`mx-auto flex max-w-6xl items-center justify-between gap-2 px-2 md:h-16 md:px-4 ${isHome ? "h-16 px-4" : "h-14"}`}>
        <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-3">
          <Link to="/provider" aria-label="Dashboard" className="hidden shrink-0 md:block">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white p-1 ring-1 ring-slate-200 dark:ring-slate-700">
              {/* The SR monogram alone: the full logo is unreadable at this size. */}
              <img src="/assets/logo-mark.png" alt="RozSewa" className="h-full w-full object-contain" />
            </span>
          </Link>

          {isHome ? (
            <div className="min-w-0">
              <p className="text-[12.5px] leading-tight text-slate-500 dark:text-slate-400">Welcome back</p>
              <h1 data-no-translate className="truncate text-[20px] font-semibold leading-tight tracking-tight text-slate-900 dark:text-white">{shopName}</h1>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => (onBack ? onBack() : navigate(location.state?.from === "/provider/manage" ? "/provider/manage" : "/provider"))}
                aria-label="Back"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-900 hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <p className="truncate text-[17px] font-semibold text-slate-900 dark:text-white">{pageTitle}</p>
            </>
          )}
        </div>

        <div className="hidden items-center gap-1.5 text-[12.5px] text-slate-500 dark:text-slate-400 lg:flex">
          <Clock className="h-3.5 w-3.5" />
          <span>{currentTime.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {currentTime.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* On phones these two are on the dashboard (and in Profile), so the
              other screens keep their title readable. The theme button stays
              for a partner not approved yet, who cannot open Profile. */}
          <div className={isHome ? "" : "hidden md:block"}>
            <LanguageSwitcher className={iconBtn} />
          </div>
          <motion.button onClick={toggleTheme} whileTap={{ scale: 0.9 }} className={`${iconBtn} ${isHome && !showFull ? "" : "!hidden md:!flex"}`} aria-label="Switch theme" title="Switch theme">
            {theme === "dark" ? <Sun className="h-[18px] w-[18px] text-amber-400" /> : <Moon className="h-[18px] w-[18px]" />}
          </motion.button>

          {user && (
            <>
              {walletBalance !== null && (
                <Link
                  to="/provider/wallet"
                  className={`hidden items-center gap-1.5 rounded-full border px-3 py-2 text-[12.5px] font-semibold transition-all duration-300 md:flex ${
                    walletFlash ? 'scale-105 ring-2 ring-blue-400' : 'scale-100'
                  } ${
                    walletBalance < 0
                      ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400'
                      : 'border-slate-200 text-slate-900 dark:border-slate-700 dark:text-white'
                  }`}
                >
                  <Wallet className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  <span>{walletBalance < 0 ? `Dues ₹${Math.abs(walletBalance).toLocaleString('en-IN')}` : `₹${walletBalance.toLocaleString('en-IN')}`}</span>
                </Link>
              )}

              {showFull && (
                <Link to="/provider/insta-work" title="Insta Work" aria-label="Insta Work" className={`${iconBtn} !hidden md:!flex`}>
                  <Zap className="h-[18px] w-[18px] text-amber-500 dark:text-amber-400" />
                </Link>
              )}

              {showFull && (
                <Link to="/provider/coins" title="RozSewa Coins" aria-label="RozSewa Coins" className={`${iconBtn} !hidden md:!flex`}>
                  <Coins className="h-[18px] w-[18px] text-amber-500 dark:text-amber-400" />
                </Link>
              )}

              {/* Always shown: admin's KYC/document messages come before approval. */}
              <Link to="/provider/notifications" title="Notifications" aria-label="Notifications" className={iconBtn}>
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-950">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>

              <Link
                to="/provider/profile"
                title="Profile"
                aria-label="Profile"
                className={`h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-600 text-[14px] font-semibold text-white md:flex ${isHome ? "flex" : "hidden"}`}
              >
                {user?.profileImage ? (
                  <img src={user.profileImage} alt="Profile" className="h-full w-full object-cover" />
                ) : (
                  initial
                )}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

export default ProviderTopNav;
