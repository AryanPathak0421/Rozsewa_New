// How a saved notification reads on the partner's Notifications page.

// Booking codes read the way they do everywhere else (#A50995), without the
// tier every ordinary service carries.
export const tidyNotification = (text) => String(text || "")
  .replace(/#([a-f0-9]{6})\b/gi, (_, c) => `#${c.toUpperCase()}`)
  .replace(/ \(Standard Service\)/g, "");

// Today shows the time alone; the heading above already says which day.
export const notificationTime = (createdAt, now = new Date()) => {
  const t = new Date(createdAt);
  if (!createdAt || Number.isNaN(t.getTime())) return "";
  const time = t.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  if (dayOf(t, now) !== "Earlier") return time;
  const year = t.getFullYear() === now.getFullYear() ? {} : { year: "numeric" };
  return `${t.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...year })}, ${time}`;
};

const dayOf = (t, now) => {
  if (t.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return t.toDateString() === yesterday.toDateString() ? "Yesterday" : "Earlier";
};

export const groupNotifications = (list, now = new Date()) => ["Today", "Yesterday", "Earlier"]
  .map((label) => ({ label, items: list.filter((n) => dayOf(new Date(n.createdAt || now), now) === label) }))
  .filter((g) => g.items.length > 0);

// The link saved with the notification wins (e.g. a KYC message opens the
// documents page); otherwise go by its type.
const BY_TYPE = {
  booking: "/provider/bookings",
  cancel: "/provider/bookings",
  lead: "/provider/leads",
  payment: "/provider/wallet",
  kit_order: "/provider/kit-store",
  skill_session: "/provider/skill-sessions",
  training: "/provider/skill-sessions",
};
export const partnerNotificationLink = (n) => {
  if (typeof n?.link === "string" && n.link.startsWith("/provider")) return n.link;
  return BY_TYPE[n?.type] || (n?.bookingId ? "/provider/bookings" : n?.leadId ? "/provider/leads" : "");
};
