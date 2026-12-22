// Booking words shown to partners, in one place.

const ACTION_TOASTS = {
  accept: "Booking accepted",
  reject: "Booking rejected",
  on_the_way: "You're on the way",
  complete: "Booking completed",
  // Sent when the partner confirms they have the money for a finished job.
  completed: "Payment confirmed",
};

export const actionToast = (action) => ACTION_TOASTS[action] || "Booking updated";

/** "Today, 12:00 PM", "Tomorrow, …" or "Fri, 25 Dec, …"; "" when unknown. */
export const requestWhen = (date, time, now = new Date()) => {
  if (date === "ASAP" || time === "ASAP") return "As soon as possible";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ""));
  if (!m) return [date, time].filter(Boolean).join(", ");
  const day = new Date(+m[1], +m[2] - 1, +m[3]);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysAway = Math.round((day - today) / 86400000);
  const label = daysAway === 0 ? "Today"
    : daysAway === 1 ? "Tomorrow"
    : day.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", ...(day.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
  return [label, time].filter(Boolean).join(", ");
};
