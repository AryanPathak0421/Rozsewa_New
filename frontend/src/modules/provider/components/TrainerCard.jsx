import { CalendarDays, MapPin, Phone, UserRound } from "lucide-react";

const dateText = (iso) => {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  return y ? new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "";
};
const timeText = (t) => {
  const [h, m] = String(t || "").split(":").map(Number);
  return Number.isFinite(h) ? `${h % 12 || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}` : "";
};

const Line = ({ icon: Icon, children }) => (
  <p className="flex items-start gap-2 text-[13.5px] leading-snug text-slate-600 dark:text-slate-300">
    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
    <span className="min-w-0 break-words">{children}</span>
  </p>
);

/** Who trains the Sewak once KYC is approved: name, address, phone. */
const TrainerCard = ({ trainer }) => {
  if (!trainer) {
    return (
      <section data-trainer="none" className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-white/10 dark:bg-white/[0.04]">
        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Your trainer</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
          No trainer is set for your city yet. RozSewa will assign one, and the name, address and phone will show here.
        </p>
      </section>
    );
  }
  const { session } = trainer;
  const map = [trainer.centreName, trainer.address].filter(Boolean).join(", ");
  return (
    <section data-trainer="set" className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-white/10 dark:bg-white/[0.04]">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"><UserRound className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 className="text-[12.5px] text-slate-500 dark:text-slate-400">Your trainer</h2>
          <p className="truncate text-[16px] font-semibold text-slate-900 dark:text-white">{trainer.name}</p>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {session?.date && <Line icon={CalendarDays}>{session.serviceName}: {dateText(session.date)}, {timeText(session.time)}{session.mode === "online" ? " (online)" : ""}</Line>}
        {map && <Line icon={MapPin}>{map}</Line>}
        {trainer.phone && <Line icon={Phone}>{trainer.phone}</Line>}
        {trainer.centrePhone && trainer.centrePhone !== trainer.phone && <Line icon={Phone}>Centre: {trainer.centrePhone}</Line>}
      </div>
      <div className="mt-3.5 flex gap-2.5">
        {trainer.phone && (
          <a href={`tel:${trainer.phone}`} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 text-[14.5px] font-semibold text-white transition-colors hover:bg-blue-700">
            <Phone className="h-4 w-4" aria-hidden="true" /> Call
          </a>
        )}
        {map && (
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(map)}`} target="_blank" rel="noreferrer"
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 text-[14.5px] font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-white/15 dark:text-white dark:hover:bg-white/5">
            <MapPin className="h-4 w-4" aria-hidden="true" /> Directions
          </a>
        )}
      </div>
    </section>
  );
};

export default TrainerCard;
