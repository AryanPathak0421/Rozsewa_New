// The tiles under "Manage your business": who sees which, and the one live
// line each of them shows. Icons and colours live in the component.
export const DEFAULT_TILES = [
  { title: "Services", desc: "What you offer", path: "/provider/services" },
  { title: "Working hours", desc: "When you are open", path: "/provider/availability" },
  { title: "Wallet", desc: "Money and payouts", path: "/provider/wallet" },
  { title: "Earnings", desc: "Your income", path: "/provider/earnings" },
  { title: "Leads", desc: "Customer requests", path: "/provider/leads" },
  { title: "Skill sessions", desc: "Training for your work", path: "/provider/skill-sessions" },
  { title: "Starter kits", desc: "Tools and uniform", path: "/provider/kit-store" },
  { title: "Reviews", desc: "What customers say", path: "/provider/reviews" },
  { title: "Staff", desc: "Your team", path: "/provider/staff" },
  { title: "Registration", desc: "Plan and referral", path: "/provider/99card" },
  { title: "Documents", desc: "KYC and certificates", path: "/provider/documents" },
  { title: "Promotions", desc: "Advertise your shop", path: "/provider/banner-promotions" },
  { title: "Support", desc: "Chat or a call back", path: "/provider/support" },
  { title: "Settings", desc: "Status and alerts", path: "/provider/settings" },
];

// Leads, paid banners, the registration plan and staff are for partners; a
// Sewak gets work as bookings, and has training and starter kits instead.
const PARTNER_ONLY = ["/provider/leads", "/provider/banner-promotions", "/provider/99card", "/provider/staff"];
const SEWAK_ONLY = ["/provider/skill-sessions", "/provider/kit-store"];

export const tilesFor = (menu, isSewak) => {
  const list = Array.isArray(menu) && menu.length > 0 ? menu : DEFAULT_TILES;
  return list.filter((t) => t?.path && !(isSewak ? PARTNER_ONLY : SEWAK_ONLY).includes(t.path));
};

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const clock = (t) => {
  const [h, m] = String(t || "").split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

// { text, tone } — tone "act" means the partner has something to do here,
// "new" that something is waiting. Null leaves the plain description.
export const tileStatus = (path, s) => {
  if (!s) return null;
  const say = (text, tone = "") => ({ text, tone });
  switch (path) {
    case "/provider/services":
      if (!s.services) return null;
      // A Sewak's services come from RozSewa, so there is none for them to add.
      if (!s.services.total) return s.services.fromCatalogue ? null : say("Add your first service", "act");
      return say(many(s.services.total, "service") + (s.services.combos ? ` · ${many(s.services.combos, "combo")}` : ""));
    case "/provider/availability":
      if (!s.hours) return null;
      if (s.hours.always) return say("Open 24 hours");
      if (!s.hours.saved) return say("Set your hours", "act");
      return say(s.hours.today ? `${clock(s.hours.today.start)} – ${clock(s.hours.today.end)}` : "Closed today");
    case "/provider/wallet":
      if (!s.wallet) return null;
      if (s.wallet.due > 0) return say(`${rupees(s.wallet.due)} due`, "act");
      return say(`${rupees(s.wallet.withdrawable)} to withdraw`);
    case "/provider/leads":
      if (!s.leads) return null;
      if (s.leads.needsBalance) return say("Add money to see", "act");
      return s.leads.open > 0 ? say(many(s.leads.open, "new lead"), "new") : say("No new leads");
    case "/provider/reviews":
      if (!s.reviews) return null;
      return say(s.reviews.total ? `${Number(s.reviews.average).toFixed(1)} ★ · ${many(s.reviews.total, "review")}` : "No reviews yet");
    case "/provider/staff":
      if (!s.staff) return null;
      if (!s.staff.total) return say("Add your team");
      return say(many(s.staff.total, "person", "people") + (s.staff.onLeave ? ` · ${s.staff.onLeave} on leave` : ""));
    case "/provider/99card":
      if (!s.plan) return null;
      if (s.plan.active) {
        const until = s.plan.until && new Date(s.plan.until);
        return say(until && !Number.isNaN(until.getTime()) ? `Active till ${until.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "Active");
      }
      return say(s.plan.freeLeft > 0 ? `${many(s.plan.freeLeft, "free job")} left` : "No plan yet");
    case "/provider/documents":
      if (!s.documents) return null;
      if (s.documents.rejected) return say(`${s.documents.rejected} to upload again`, "act");
      if (s.documents.approved) return say("KYC approved");
      return s.documents.pending ? say("Being checked") : say("Finish your KYC", "act");
    case "/provider/banner-promotions":
      if (!s.promotions) return null;
      if (s.promotions.running) return say(`${many(s.promotions.running, "banner")} live`);
      return s.promotions.waiting ? say(`${s.promotions.waiting} being checked`) : null;
    case "/provider/support":
      return s.support?.open ? say(many(s.support.open, "open request")) : null;
    case "/provider/skill-sessions":
      return s.skillSessions?.upcoming ? say(`${s.skillSessions.upcoming} upcoming`, "new") : null;
    case "/provider/kit-store":
      return s.kits?.active ? say(`${many(s.kits.active, "order")} on the way`) : null;
    default:
      return null;
  }
};
