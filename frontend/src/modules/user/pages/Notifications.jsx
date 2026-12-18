import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Bell, BellRing, PackageCheck, Tag, Info, Trash2, CheckCircle2, CheckCheck, DollarSign, AlertCircle, MessageSquare, XCircle, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import PageHeader from "@/modules/user/components/PageHeader";
import { useConfirm } from "@/hooks/useConfirm";

const Notifications = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const confirm = useConfirm();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        // The list is the twenty most recent. How many are unread is a
        // question about all of them, so it is asked separately.
        const [{ data }, { data: unread }] = await Promise.all([
          API.get("/notifications"),
          API.get("/notifications/unread-count")
        ]);
        setNotifications(data);
        setUnreadCount(unread.unreadCount ?? 0);
      } catch (err) {
        console.error("Failed to fetch notifications", err);
      }
    };
    fetchNotifications();

    const handleNewNotification = (e) => {
        const newNotif = e.detail;
        setNotifications(prev => [newNotif, ...prev]);
    };

    window.addEventListener('NEW_NOTIFICATION', handleNewNotification);
    return () => window.removeEventListener('NEW_NOTIFICATION', handleNewNotification);
  }, []);

  const handleNotificationClick = async (notif) => {
    if (!notif.isRead) {
      try {
        await API.patch(`/notifications/${notif._id || notif.id}/read`);
        setNotifications(prev => prev.map(n => (n._id === notif._id || n.id === notif.id) ? { ...n, isRead: true } : n));
      } catch (err) {
        console.error("Failed to mark notification as read", err);
      }
    }

    // A notification that names its screen (e.g. the offer to answer) opens it.
    let targetLink = notif.link || "";
    if (targetLink) {
      // its own screen
    } else if (notif.type === "booking" || notif.bookingId) {
      targetLink = "/my-bookings";
    } else if (notif.type === "payment") {
      targetLink = "/wallet";
    } else if (notif.type === "bazaar") {
      targetLink = "/my-bazaar-ads";
    }

    if (targetLink) {
      navigate(targetLink);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await API.patch("/notifications/read-all");
      setNotifications(notifications.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
      window.dispatchEvent(new Event('NOTIFICATIONS_UPDATED'));
      toast({ title: "All Marked as Read" });
    } catch (err) {
      console.error("Failed to mark all as read", err);
    }
  };

  const handleClearAll = async () => {
    const ok = await confirm("All your notifications will be removed. This can't be undone.", { title: "Clear all notifications?", confirmLabel: "Clear all", destructive: true });
    if (!ok) return;
    try {
      await API.delete("/notifications");
      setNotifications([]);
      setUnreadCount(0);
      window.dispatchEvent(new Event('NOTIFICATIONS_UPDATED'));
      toast({ title: "Notifications Cleared!" });
    } catch (err) {
      console.error("Failed to clear notifications", err);
      toast({ title: "Failed to clear notifications", variant: "destructive" });
    }
  };

  const deleteNotification = async (id) => {
    try {
      await API.delete(`/notifications/${id}`);
      setNotifications(notifications.filter(n => n._id !== id));
      toast({ title: "Notification Removed" });
    } catch (err) {
      console.error("Failed to delete notification", err);
    }
  };

  const getIconConfig = (notif) => {
    const title = String(notif.title || "").toLowerCase();
    if (/cancel|reject|declin|fail/.test(title)) return { icon: XCircle, color: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-500/10" };
    switch(notif.type) {
      case 'booking': return { icon: PackageCheck, color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-500/10" };
      case 'promo': return { icon: Tag, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-500/10" };
      case 'payment': return { icon: DollarSign, color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-50 dark:bg-amber-500/10" };
      case 'alert': return { icon: AlertCircle, color: "text-rose-600 dark:text-rose-400", bg: "bg-rose-50 dark:bg-rose-500/10" };
      case 'bazaar': return { icon: MessageSquare, color: "text-cyan-600 dark:text-cyan-400", bg: "bg-cyan-50 dark:bg-cyan-500/10" };
      default: return { icon: Bell, color: "text-violet-600 dark:text-violet-400", bg: "bg-violet-50 dark:bg-violet-500/10" };
    }
  };

  // "4:50 PM" today, "Yesterday" or "12 Dec" further back.
  const whenOf = (d) => {
    const t = new Date(d);
    if (Number.isNaN(t.getTime())) return "";
    if (t.toDateString() === new Date().toDateString()) return t.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    return t.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  };
  // Booking codes read the way they do everywhere else (#A50995).
  const tidy = (text) => String(text || "").replace(/#([a-f0-9]{6})\b/gi, (_, c) => `#${c.toUpperCase()}`).replace(/ \(Standard Service\)/g, "");

  const groupByCategory = (notifs) => {
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    
    return notifs.reduce((acc, notif) => {
      const dateStr = new Date(notif.createdAt).toDateString();
      let group = "Older";
      if (dateStr === today) group = "Today";
      else if (dateStr === yesterday) group = "Yesterday";
      
      if (!acc[group]) acc[group] = [];
      acc[group].push(notif);
      return acc;
    }, {});
  };

  const grouped = groupByCategory(notifications);
  const groups = ["Today", "Yesterday", "Older"].filter(g => grouped[g] && grouped[g].length > 0);


  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 font-sans pb-28 md:pb-8">
      <PageHeader title="Notifications" subtitle={unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"} back="/"
        right={(
          <div className="flex items-center gap-2 shrink-0">
            {unreadCount > 0 && (
              <button onClick={handleMarkAllAsRead} title="Mark Read" aria-label="Mark all as read" className="flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-2.5 sm:px-3.5 text-[13px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800 transition-colors shrink-0">
                <CheckCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" /> <span className="hidden sm:inline">Mark Read</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button onClick={handleClearAll} title="Clear All" aria-label="Clear all notifications" className="flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-2.5 sm:px-3.5 text-[13px] font-medium text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-500/10 transition-colors shrink-0">
                <Trash2 className="h-4 w-4" /> <span className="hidden sm:inline">Clear All</span>
              </button>
            )}
          </div>
        )}
      />
      <main className="mx-auto max-w-2xl px-4 pt-2">

        {notifications.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-6 py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-900">
              <BellRing className="h-8 w-8 text-slate-400" />
            </div>
            <h2 className="mt-4 text-[17px] font-semibold text-slate-900 dark:text-white">You're all caught up!</h2>
            <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">No new notifications right now. We'll let you know when there's an update.</p>
          </motion.div>
        ) : (
          <div className="space-y-5">
            {groups.map((group) => (
              <section key={group}>
                <h3 className="mb-1 text-[13px] font-semibold text-slate-500 dark:text-slate-400">{group}</h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  <AnimatePresence initial={false}>
                    {grouped[group].map((notif) => {
                      const conf = getIconConfig(notif);
                      const Icon = conf.icon;
                      return (
                        <motion.div key={notif._id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}
                          onClick={() => handleNotificationClick(notif)}
                          className={`group relative -mx-4 flex cursor-pointer items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900 ${notif.isRead ? "" : "bg-blue-50/50 dark:bg-blue-500/5"}`}>
                          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${conf.bg}`}>
                            <Icon className={`h-5 w-5 ${conf.color}`} strokeWidth={1.9} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className={`min-w-0 flex-1 text-[14.5px] leading-snug text-slate-900 dark:text-white ${notif.isRead ? "font-medium" : "font-semibold"}`}>{tidy(notif.title)}</h4>
                              <span className="mt-0.5 flex shrink-0 items-center gap-1.5 text-[11.5px] text-slate-400">
                                {whenOf(notif.createdAt)}
                                {!notif.isRead && <span className="h-2 w-2 rounded-full bg-blue-600" aria-label="Unread" />}
                              </span>
                            </div>
                            <p className={`mt-0.5 line-clamp-3 text-[13px] leading-relaxed ${notif.isRead ? "text-slate-500 dark:text-slate-400" : "text-slate-700 dark:text-slate-300"}`}>{tidy(notif.message)}</p>
                          </div>

                          <button type="button" onClick={(e) => { e.stopPropagation(); deleteNotification(notif._id); }}
                            aria-label="Delete notification" title="Delete"
                            className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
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
        )}

        {notifications.length > 0 && (
          <button onClick={handleClearAll} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-[14px] font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-slate-800 dark:text-red-400 dark:hover:bg-red-500/10">
            <Trash2 className="h-4 w-4" /> Clear all notifications
          </button>
        )}
      </main>
      <BottomNav />
    </div>
  );
};

export default Notifications;
