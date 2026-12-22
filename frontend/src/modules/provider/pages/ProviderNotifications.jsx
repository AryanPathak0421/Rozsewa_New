import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle, Bell, BellRing, CalendarCheck, CheckCheck, FileCheck2, GraduationCap,
  Inbox, Package, Tag, Trash2, Wallet, WifiOff, X, XCircle
} from "lucide-react";
import ProviderTopNav from "@/modules/provider/components/ProviderTopNav";
import ProviderBottomNav from "@/modules/provider/components/ProviderBottomNav";
import API from "@/lib/api";
import { useToast } from "@/components/ui/use-toast";
import { useConfirm } from "@/hooks/useConfirm";
import { groupNotifications, notificationTime, partnerNotificationLink, tidyNotification } from "@/lib/notificationText";

const BLUE = "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300";
const GREEN = "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300";
const AMBER = "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300";
const VIOLET = "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300";
const RED = "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300";
const SLATE = "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300";

const LOOK = {
  booking: [CalendarCheck, BLUE],
  lead: [Inbox, VIOLET],
  payment: [Wallet, GREEN],
  sos: [AlertTriangle, RED],
  offer: [Tag, AMBER],
  kit_order: [Package, AMBER],
  skill_session: [GraduationCap, VIOLET],
  training: [GraduationCap, VIOLET],
};
const lookOf = (n) => {
  if (n.type === "cancel" || /cancel|reject|declin|fail/i.test(n.title || "")) return [XCircle, RED];
  if (/kyc|document/i.test(n.title || "")) return [FileCheck2, VIOLET];
  return LOOK[n.type] || [Bell, SLATE];
};

const idOf = (n) => n._id || n.id;
// The bell in the header counts unread ones; it asks again when told.
const announce = () => window.dispatchEvent(new Event("NOTIFICATIONS_UPDATED"));

const pill = "flex h-10 items-center gap-1.5 rounded-full border border-slate-200 px-3.5 text-[13px] font-medium transition-colors dark:border-white/10";

const ProviderNotifications = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const confirm = useConfirm();
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      // The list is the twenty most recent; how many are unread is a question
      // about all of them, so it is asked separately.
      const [{ data }, { data: count }] = await Promise.all([
        API.get("/notifications"),
        API.get("/notifications/unread-count"),
      ]);
      setNotifications(Array.isArray(data) ? data : []);
      setUnread(count?.unreadCount || 0);
      setFailed(false);
    } catch (err) {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // The live message has no id to open or delete by, so the saved one is fetched.
    window.addEventListener("NEW_NOTIFICATION", load);
    return () => window.removeEventListener("NEW_NOTIFICATION", load);
  }, [load]);

  const markAllRead = async () => {
    try {
      await API.patch("/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnread(0);
      announce();
    } catch (err) {
      toast({ title: "Could not mark them as read", description: "Please try again.", variant: "destructive" });
    }
  };

  const clearAll = async () => {
    const ok = await confirm("All your notifications will be removed. This can't be undone.", { title: "Clear all notifications?", confirmLabel: "Clear all", destructive: true });
    if (!ok) return;
    try {
      await API.delete("/notifications");
      setNotifications([]);
      setUnread(0);
      announce();
      toast({ title: "Notifications cleared" });
    } catch (err) {
      toast({ title: "Could not clear notifications", description: "Please try again.", variant: "destructive" });
    }
  };

  const remove = async (n) => {
    try {
      await API.delete(`/notifications/${idOf(n)}`);
      setNotifications((prev) => prev.filter((x) => idOf(x) !== idOf(n)));
      if (!n.isRead) setUnread((c) => Math.max(0, c - 1));
      announce();
    } catch (err) {
      toast({ title: "Could not delete this notification", description: "Please try again.", variant: "destructive" });
    }
  };

  const open = async (n) => {
    if (!n.isRead) {
      try {
        await API.patch(`/notifications/${idOf(n)}/read`);
        setNotifications((prev) => prev.map((x) => (idOf(x) === idOf(n) ? { ...x, isRead: true } : x)));
        setUnread((c) => Math.max(0, c - 1));
        announce();
      } catch (err) {
        console.error("Failed to mark notification as read", err);
      }
    }
    const link = partnerNotificationLink(n);
    if (link) navigate(link);
  };

  const groups = groupNotifications(notifications);

  return (
    <div className="min-h-[100dvh] bg-background pb-20 md:pb-8">
      <ProviderTopNav />
      <main className="mx-auto max-w-2xl px-4 pb-6 pt-3 md:pt-8">
        <h1 className="sr-only">Notifications</h1>

        {loading ? (
          <div className="space-y-3" aria-label="Loading notifications">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-slate-100 dark:bg-white/10" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="h-3.5 w-2/5 animate-pulse rounded bg-slate-100 dark:bg-white/10" />
                  <div className="h-3 w-4/5 animate-pulse rounded bg-slate-100 dark:bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-20 text-center">
            <span className={`flex h-16 w-16 items-center justify-center rounded-full ${failed ? SLATE : BLUE}`}>
              {failed ? <WifiOff className="h-7 w-7" strokeWidth={1.8} /> : <BellRing className="h-7 w-7" strokeWidth={1.8} />}
            </span>
            <h2 className="mt-4 text-[17px] font-semibold text-slate-900 dark:text-white">{failed ? "Could not load notifications" : "You're all caught up"}</h2>
            <p className="mt-1 max-w-xs text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {failed ? "Check your internet and try again." : "New bookings, payments and account updates will show here."}
            </p>
            {failed && (
              <button type="button" onClick={() => { setLoading(true); load(); }} className="mt-5 h-11 rounded-xl bg-blue-600 px-6 text-[14px] font-semibold text-white transition-colors hover:bg-blue-700">
                Try again
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-[14px] text-slate-600 dark:text-slate-300" aria-live="polite">
                {unread > 0 ? <><span className="font-semibold text-slate-900 dark:text-white">{unread}</span> unread</> : "All read"}
              </p>
              <div className="flex shrink-0 gap-2">
                {unread > 0 && (
                  <button type="button" onClick={markAllRead} className={`${pill} text-slate-900 hover:bg-slate-50 dark:text-white dark:hover:bg-white/5`}>
                    <CheckCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" /> Mark all read
                  </button>
                )}
                <button type="button" onClick={clearAll} className={`${pill} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10`}>
                  <Trash2 className="h-4 w-4" /> Clear all
                </button>
              </div>
            </div>

            <div className="space-y-6">
              {groups.map(({ label, items }) => (
                <section key={label}>
                  <h2 className="mb-2 text-[13px] font-semibold text-slate-500 dark:text-slate-400">{label}</h2>
                  <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/[0.06] dark:border-white/10 dark:bg-white/[0.03]">
                    <AnimatePresence initial={false}>
                      {items.map((n) => {
                        const [Icon, tint] = lookOf(n);
                        const title = tidyNotification(n.title);
                        return (
                          <motion.div key={idOf(n)} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }}
                            className={`flex items-start overflow-hidden ${n.isRead ? "" : "bg-blue-50/60 dark:bg-blue-500/[0.07]"}`}>
                            <button type="button" onClick={() => open(n)}
                              className="flex min-w-0 flex-1 items-start gap-3 py-3.5 pl-4 pr-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500">
                              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tint}`}>
                                <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={`flex items-center gap-2 text-[14.5px] leading-snug text-slate-900 dark:text-white ${n.isRead ? "font-medium" : "font-semibold"}`}>
                                  <span className="min-w-0 break-words">{title}</span>
                                  {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"><span className="sr-only">Unread</span></span>}
                                </span>
                                <span className={`mt-0.5 block break-words text-[13px] leading-relaxed ${n.isRead ? "text-slate-500 dark:text-slate-400" : "text-slate-700 dark:text-slate-300"}`}>
                                  {tidyNotification(n.desc || n.message)}
                                </span>
                                <span className="mt-1 block text-[12px] text-slate-500 dark:text-slate-400">{notificationTime(n.createdAt)}</span>
                              </span>
                            </button>
                            <button type="button" onClick={() => remove(n)} aria-label={`Delete: ${title}`} title="Delete"
                              className="mr-1.5 mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400">
                              <X className="h-4 w-4" />
                            </button>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </main>
      <ProviderBottomNav />
    </div>
  );
};

export default ProviderNotifications;
