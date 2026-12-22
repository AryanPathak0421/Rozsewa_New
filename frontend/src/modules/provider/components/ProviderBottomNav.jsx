import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Home, Calendar, LayoutGrid, Wallet, Briefcase, Wrench } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { DEFAULT_TILES } from "@/lib/businessTiles";

const ProviderBottomNav = () => {
  const location = useLocation();
  const { user, loading } = useAuth();
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    const handleFocusIn = (e) => {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) {
        setIsKeyboardOpen(true);
      }
    };

    const handleFocusOut = () => {
      setIsKeyboardOpen(false);
    };

    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('focusout', handleFocusOut);
    
    return () => {
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  // During initial loading, read from localStorage so nav doesn't flash empty
  const effectiveUser = user || (() => {
    try {
      const saved = localStorage.getItem("rozsewa_auth_provider");
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  })();

  // Only restrict AFTER auth is confirmed (not during the brief loading window)
  const isRestricted = loading
    ? false // Show all items while loading to prevent flash
    : (effectiveUser?.role === 'sewak' || effectiveUser?.providerCategory === 'sewak')
        ? !effectiveUser?.kycVerified
        : effectiveUser?.status !== 'verified';

  // Leads are for partners; a Sewak gets work as bookings.
  const isSewakUser = effectiveUser?.role === 'sewak' || effectiveUser?.providerCategory === 'sewak';

  const navItems = [
    { icon: Home, label: "Home", path: "/provider" },
    ...(!isRestricted ? [
      { icon: Calendar, label: "Bookings", path: "/provider/bookings" },
      ...(!isSewakUser ? [{ icon: Briefcase, label: "Leads", path: "/provider/leads" }] : []),
      { icon: Wrench, label: "Services", path: "/provider/services" },
      { icon: Wallet, label: "Wallet", path: "/provider/wallet" },
      { icon: LayoutGrid, label: "Manage", path: "/provider/manage" },
    ] : [])
  ];

  // Only Home before approval: a bar with one button helps nobody.
  if (navItems.length < 2) return null;

  // A page opened from Manage (Staff, Documents...) has no tab of its own, so
  // it keeps Manage lit.
  const here = location.pathname.replace(/\/$/, "");
  const own = navItems.find((i) => (i.path === "/provider" ? here === i.path : here.startsWith(i.path)));
  const activePath = own?.path || (DEFAULT_TILES.some((t) => here.startsWith(t.path)) ? "/provider/manage" : null);

  return (
    <>
      {/* Room at the end of the page, so its last button clears the bar
          (same as the customer app's BottomNav). */}
      <div aria-hidden="true" className="md:hidden" style={{ height: "calc(24px + env(safe-area-inset-bottom))" }} />
      <nav
        aria-label="Main"
        className={`fixed bottom-6 left-4 right-4 z-40 md:hidden transition-all duration-300 ${isKeyboardOpen ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'}`}
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto flex max-w-md items-center justify-between rounded-[22px] border border-slate-200/70 bg-white/90 p-1.5 shadow-[0_10px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-slate-700/60 dark:bg-slate-900/90 dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          {navItems.map((item) => {
            const isActive = item.path === activePath;
            return (
              <Link key={item.path} to={item.path} aria-current={isActive ? "page" : undefined}
                className="relative flex h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl">
                {isActive && (
                  <motion.span
                    layoutId="provider-bottomnav-pill"
                    className="absolute inset-0 rounded-2xl bg-blue-50 dark:bg-blue-500/15"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <motion.span whileTap={{ scale: 0.9 }} className={`relative ${isActive ? "text-blue-600 dark:text-blue-400" : "text-slate-500 dark:text-slate-400"}`}>
                  <item.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.3 : 1.8} />
                </motion.span>
                <span className={`relative text-[11px] leading-none ${isActive ? "font-semibold text-blue-600 dark:text-blue-400" : "font-medium text-slate-500 dark:text-slate-400"}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
};

export default ProviderBottomNav;
