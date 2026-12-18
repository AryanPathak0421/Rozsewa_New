import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Home, ClipboardList, ShoppingBag, MessageSquare, MoreHorizontal } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import API from "@/lib/api";

const tabs = [
  { icon: Home, label: "Home", path: "/", also: ["/home"] },
  { icon: ClipboardList, label: "Projects", path: "/my-bookings" },
  { icon: ShoppingBag, label: "Bazaar", path: "/bazaar" },
  { icon: MessageSquare, label: "Inbox", path: "/notifications" },
  { icon: MoreHorizontal, label: "More", path: "/profile" },
];

const BottomNav = ({ mode = "partner" }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }

    const fetchUnread = async () => {
      try {
        const { data } = await API.get('/notifications/unread-count');
        if (data && data.unreadCount !== undefined) {
          setUnreadCount(data.unreadCount);
        }
      } catch (err) {
        console.error("Failed to fetch unread count");
      }
    };
    fetchUnread();

    const handleNewNotif = () => {
      setUnreadCount(prev => prev + 1);
    };

    window.addEventListener('NEW_NOTIFICATION', handleNewNotif);
    window.addEventListener('focus', fetchUnread);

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
      window.removeEventListener('NEW_NOTIFICATION', handleNewNotif);
      window.removeEventListener('focus', fetchUnread);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, [user, location.pathname]);

  return (
    <>
    {/* Room at the end of the page: the pages' own bottom padding is only as
        tall as the bar, so the last button ended up touching it, and under it
        on phones that lift the bar above the home indicator. */}
    <div aria-hidden="true" className="md:hidden" style={{ height: "calc(24px + env(safe-area-inset-bottom))" }} />
    <motion.nav
      aria-label="Main"
      className={`fixed bottom-6 left-4 right-4 z-40 md:hidden transition-all duration-300 ${isKeyboardOpen ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'}`}
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex max-w-md items-center justify-between rounded-[22px] border border-slate-200/70 bg-white/90 p-1.5 shadow-[0_10px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-slate-700/60 dark:bg-slate-900/90 dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = location.pathname === tab.path
            || (tab.also || []).includes(location.pathname)
            || (tab.path !== "/" && location.pathname.startsWith(tab.path));
          
          let displayLabel = tab.label;
          let displayPath = tab.path;
          if (tab.label === "Pros") {
            displayLabel = mode === "sewak" ? "Sewaks" : "Pros";
            displayPath = mode === "sewak" ? "/shops?mode=sewak" : "/shops";
          }

          return (
            <motion.button
              key={tab.path}
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => navigate(displayPath)}
              aria-current={active ? "page" : undefined}
              className="relative flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl"
            >
              {/* Active tab: a soft pill that slides between tabs */}
              {active && (
                <motion.span
                  layoutId="bottomnav-pill"
                  className="absolute inset-0 rounded-2xl bg-blue-50 dark:bg-blue-500/15"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <motion.span
                key={active ? "on" : "off"}
                initial={active ? { y: 3, scale: 0.85 } : false}
                animate={{ y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className={`relative flex items-center justify-center transition-colors ${active ? "text-blue-600 dark:text-blue-400" : "text-slate-500 dark:text-slate-400"}`}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.3 : 1.8} />
                {tab.label === "Inbox" && unreadCount > 0 && (
                  <motion.span
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9.5px] font-bold text-white ring-2 ring-white dark:ring-slate-900"
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </motion.span>
                )}
              </motion.span>
              <span className={`relative text-[11px] leading-none transition-colors ${active ? "font-semibold text-blue-600 dark:text-blue-400" : "font-medium text-slate-500 dark:text-slate-400"}`}>
                {displayLabel}
              </span>
            </motion.button>
          );
        })}
      </div>
    </motion.nav>
    </>
  );
};

export default BottomNav;
