import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Star, Loader2, Phone, MessageSquare, CheckCircle2, Eye, RotateCcw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";

const STATUSES = [
  { id: "", label: "All" },
  { id: "new", label: "New" },
  { id: "read", label: "Read" },
  { id: "resolved", label: "Resolved" },
];
const TOPICS = { app: "App", service: "Service", pricing: "Pricing", suggestion: "Suggestion", other: "Other" };
const STATUS_TONE = {
  new: "bg-blue-50 text-blue-700",
  read: "bg-gray-100 text-gray-600",
  resolved: "bg-emerald-50 text-emerald-700",
};

const Stars = ({ value, size = "h-4 w-4" }) => (
  <span className="flex items-center gap-0.5" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} className={`${size} ${n <= value ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} />
    ))}
  </span>
);

/** General feedback users send from the home page (Admin → User Feedback). */
const AdminAppFeedback = () => {
  const { setTitle } = useOutletContext();
  const { toast } = useToast();
  const [status, setStatus] = useState("");
  const [rating, setRating] = useState("");
  const [topic, setTopic] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => { setTitle("User Feedback"); }, [setTitle]);

  const load = useCallback(async () => {
    try {
      const { data: d } = await API.get("/admin/app-feedback", { params: { status, rating, topic, page, limit: 20 } });
      setData(d);
    } catch {
      setData({ items: [], page: 1, pages: 1, total: 0, stats: { total: 0, newCount: 0, avgRating: 0, byRating: {} } });
      toast({ title: "Could not load feedback", variant: "destructive" });
    }
  }, [status, rating, topic, page, toast]);

  useEffect(() => { load(); }, [load]);

  const setItemStatus = async (id, next) => {
    setBusyId(id);
    try {
      await API.patch(`/admin/app-feedback/${id}`, { status: next });
      await load();
    } catch (err) {
      toast({ title: "Could not update", description: err.response?.data?.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const stats = data?.stats;
  const maxBar = stats ? Math.max(1, ...Object.values(stats.byRating || {})) : 1;

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-[12px] font-medium text-gray-500">Total feedback</p>
          <p className="mt-1 text-[26px] font-semibold text-gray-900">{stats ? stats.total : "–"}</p>
          <p className="text-[12px] text-blue-600">{stats ? `${stats.newCount} new` : ""}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-[12px] font-medium text-gray-500">Average rating</p>
          <div className="mt-1 flex items-center gap-2">
            <p className="text-[26px] font-semibold text-gray-900">{stats ? stats.avgRating || "–" : "–"}</p>
            {stats?.avgRating > 0 && <Stars value={Math.round(stats.avgRating)} />}
          </div>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="mb-2 text-[12px] font-medium text-gray-500">By rating</p>
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} className="flex items-center gap-2 text-[11px] text-gray-500">
              <span className="w-3">{n}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${((stats?.byRating?.[n] || 0) / maxBar) * 100}%` }} />
              </div>
              <span className="w-6 text-right">{stats?.byRating?.[n] || 0}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-gray-100 p-1">
          {STATUSES.map((s) => (
            <button
              key={s.id || "all"}
              type="button"
              onClick={() => { setStatus(s.id); setPage(1); }}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold ${status === s.id ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <select
          value={rating}
          onChange={(e) => { setRating(e.target.value); setPage(1); }}
          className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-[13px]"
          aria-label="Filter by rating"
        >
          <option value="">All ratings</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
        </select>
        <select
          value={topic}
          onChange={(e) => { setTopic(e.target.value); setPage(1); }}
          className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-[13px]"
          aria-label="Filter by topic"
        >
          <option value="">All topics</option>
          {Object.entries(TOPICS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>

      {/* List */}
      {!data ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
      ) : data.items.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-gray-200 bg-white py-14 text-center">
          <MessageSquare className="h-8 w-8 text-gray-300" />
          <p className="mt-2 text-[14px] font-semibold text-gray-700">No feedback here yet</p>
          <p className="text-[12px] text-gray-500">Feedback users send from the home page shows up here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((f) => (
            <div key={f.id} className={`rounded-2xl border bg-white p-4 ${f.status === "new" ? "border-blue-200" : "border-gray-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[14px] font-semibold text-gray-900">{f.user.name || "User"}</p>
                    <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10.5px] font-medium capitalize text-gray-600">{f.user.role}</span>
                    <span className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold capitalize ${STATUS_TONE[f.status]}`}>{f.status}</span>
                  </div>
                  {f.user.mobile && (
                    <a href={`tel:${f.user.mobile}`} className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-gray-500 hover:text-blue-600">
                      <Phone className="h-3 w-3" /> {f.user.mobile}
                    </a>
                  )}
                </div>
                <div className="text-right">
                  <Stars value={f.rating} />
                  <p className="mt-1 text-[11px] text-gray-400">{new Date(f.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                </div>
              </div>
              <span className="mt-3 inline-block rounded-full border border-gray-200 px-2.5 py-0.5 text-[11.5px] font-medium text-gray-600">{TOPICS[f.topic] || f.topic}</span>
              <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-gray-700">{f.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {f.status === "new" && (
                  <button type="button" disabled={busyId === f.id} onClick={() => setItemStatus(f.id, "read")} className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                    <Eye className="h-3.5 w-3.5" /> Mark read
                  </button>
                )}
                {f.status !== "resolved" ? (
                  <button type="button" disabled={busyId === f.id} onClick={() => setItemStatus(f.id, "resolved")} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                  </button>
                ) : (
                  <button type="button" disabled={busyId === f.id} onClick={() => setItemStatus(f.id, "read")} className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                    <RotateCcw className="h-3.5 w-3.5" /> Reopen
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {data && data.pages > 1 && (
        <div className="flex items-center justify-between">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-gray-200 bg-white px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-40">Previous</button>
          <span className="text-[13px] text-gray-500">Page {data.page} of {data.pages}</span>
          <button type="button" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-gray-200 bg-white px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
};

export default AdminAppFeedback;
