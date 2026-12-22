import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUp, ChevronRight, Clock, RotateCw, Wrench } from "lucide-react";
import API from "@/lib/api";

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const jobs = (n) => `${n} ${n === 1 ? "job" : "jobs"}`;
const dayName = (d, i, all) => {
  if (i === all.length - 1) return "Today";
  if (i === all.length - 2) return "Yesterday";
  return new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
};

const shell = "rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-white/10 dark:bg-white/[0.04] sm:p-5";
const linkBtn = "flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 text-[13.5px] font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-white/15 dark:text-white dark:hover:bg-white/5";

/** The last seven days: what came in, from how many jobs, and on which day.
 *  With nothing earned there is nothing to plot, so it says what helps. */
const WeekEarningsCard = () => {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await API.get("/provider/stats");
      if (!Array.isArray(res.data?.chartData)) throw new Error("no days");
      setData(res.data);
    } catch (err) {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (failed) {
    return (
      <div className={`${shell} flex items-center justify-between gap-3`}>
        <p className="text-[13.5px] text-slate-600 dark:text-slate-300">Your last 7 days did not load.</p>
        <button type="button" onClick={load} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold text-blue-600 dark:text-blue-300"><RotateCw className="h-4 w-4" /> Try again</button>
      </div>
    );
  }
  if (!data) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/[0.06]" aria-label="Loading your last 7 days" />;

  const days = data.chartData;
  const total = days.reduce((sum, d) => sum + d.amount, 0);
  const jobCount = days.reduce((sum, d) => sum + (d.jobs || 0), 0);
  const before = Number(data.previousWeek) || 0;

  if (total <= 0) {
    return (
      <div className={shell}>
        <p className="text-[13px] text-slate-500 dark:text-slate-400">Last 7 days</p>
        <h3 className="mt-0.5 text-[17px] font-semibold text-slate-900 dark:text-white">{jobCount > 0 ? `${jobs(jobCount)} done, no earnings yet` : "No earnings yet"}</h3>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
          {before > 0 ? `You earned ${rupees(before)} in the 7 days before. ` : ""}Stay online, and keep your services and working hours up to date so customers can book you.
        </p>
        <div className="mt-4 flex gap-3">
          <Link to="/provider/services" className={linkBtn}><Wrench className="h-4 w-4" /> Services</Link>
          <Link to="/provider/availability" className={linkBtn}><Clock className="h-4 w-4" /> Working hours</Link>
        </div>
      </div>
    );
  }

  const max = Math.max(...days.map((d) => d.amount));
  const best = days.findIndex((d) => d.amount === max);
  const at = picked ?? best;
  const day = days[at];
  const change = total - before;

  return (
    <div className={shell}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-slate-500 dark:text-slate-400">Last 7 days</p>
          <p className="mt-0.5 text-[28px] font-semibold leading-tight tracking-tight text-slate-900 dark:text-white">{rupees(total)}</p>
          {before > 0 && Math.round(change) !== 0 && (
            <p className={`mt-0.5 flex items-center gap-1 text-[13px] ${change > 0 ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"}`}>
              {change > 0 && <ArrowUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              {rupees(Math.abs(change))} {change > 0 ? "more" : "less"} than the 7 days before
            </p>
          )}
        </div>
        <Link to="/provider/earnings" className="-mr-2 flex h-10 shrink-0 items-center gap-0.5 rounded-lg px-2 text-[13.5px] font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10">Details <ChevronRight className="h-4 w-4" /></Link>
      </div>

      <p className="mt-4 text-[13px] text-slate-600 dark:text-slate-300" aria-live="polite">
        <span className="font-semibold text-slate-900 dark:text-white">{dayName(day, at, days)}</span> · {rupees(day.amount)}{day.jobs > 0 ? ` from ${jobs(day.jobs)}` : ""}
      </p>
      <div className="mt-2 flex">
        {days.map((d, i) => (
          <button key={d.date} type="button" onClick={() => setPicked(i)} onMouseEnter={() => setPicked(i)} onFocus={() => setPicked(i)} aria-pressed={i === at}
            aria-label={`${dayName(d, i, days)}: ${rupees(d.amount)}, ${jobs(d.jobs || 0)}`}
            className="flex min-w-0 flex-1 flex-col items-center rounded-lg pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
            <span className="flex h-24 w-full items-end justify-center border-b border-slate-200 dark:border-white/15">
              {d.amount > 0 && (
                <span className={`w-6 rounded-t transition-colors ${i === at ? "bg-blue-600 dark:bg-blue-500" : "bg-blue-200 dark:bg-blue-500/35"}`} style={{ height: `${Math.max(4, (d.amount / max) * 100)}%` }} />
              )}
            </span>
            <span className={`py-2 text-[12px] leading-none ${i === at ? "font-semibold text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}`}>{d.day}</span>
          </button>
        ))}
      </div>

      <dl className="mt-2 grid grid-cols-2 border-t border-slate-100 pt-3 dark:border-white/[0.07]">
        <div>
          <dt className="text-[12.5px] text-slate-500 dark:text-slate-400">Jobs done</dt>
          <dd className="mt-0.5 text-[15px] font-semibold text-slate-900 dark:text-white">{jobCount}</dd>
        </div>
        <div>
          <dt className="text-[12.5px] text-slate-500 dark:text-slate-400">Best day</dt>
          <dd className="mt-0.5 text-[15px] font-semibold text-slate-900 dark:text-white">{days[best].day} · {rupees(max)}</dd>
        </div>
      </dl>
    </div>
  );
};

export default WeekEarningsCard;
