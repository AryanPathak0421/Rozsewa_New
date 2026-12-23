import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Briefcase, Check, Loader2, Phone, X } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";

const TABS = [["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"]];
const WHERE = { home: "Home visit", shop: "At the shop", "24x7": "24x7" };

/** Services partners want to offer that RozSewa's list does not have. */
const AdminServiceRequests = () => {
  const { setTitle } = useOutletContext();
  const { toast } = useToast();
  const [status, setStatus] = useState("pending");
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null); // { id, reason }

  useEffect(() => { setTitle("Partner Services"); }, [setTitle]);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const { data: d } = await API.get("/admin/service-requests", { params: { status } });
      setData(d);
    } catch {
      setFailed(true);
    }
  }, [status]);
  useEffect(() => { setData(null); load(); }, [load]);

  const review = async (id, body) => {
    setBusyId(id);
    try {
      await API.patch(`/admin/service-requests/${id}`, body);
      toast({ title: body.status === "approved" ? "Approved: it is on sale now" : "Rejected: the partner is told why" });
      setRejecting(null);
    } catch (err) {
      toast({ title: "Could not save", description: err.response?.data?.message || "Please try again.", variant: "destructive" });
    } finally {
      await load();
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-[13.5px] text-gray-500">Services partners added themselves. Customers see one only after you approve it.</p>
      <div className="flex w-fit rounded-xl bg-gray-100 p-1">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => { setStatus(id); setRejecting(null); }} aria-pressed={status === id}
            className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold ${status === id ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>
            {label}{id === "pending" && data?.pending > 0 ? ` (${data.pending})` : ""}
          </button>
        ))}
      </div>

      {failed ? (
        <div className="rounded-2xl border border-gray-200 bg-white py-12 text-center">
          <p className="text-[14px] font-semibold text-gray-700">Could not load the list</p>
          <button type="button" onClick={load} className="mt-3 rounded-lg border border-gray-200 px-4 py-2 text-[13px] font-semibold">Try again</button>
        </div>
      ) : !data ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
      ) : data.items.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-gray-200 bg-white py-14 text-center">
          <Briefcase className="h-8 w-8 text-gray-300" />
          <p className="mt-2 text-[14px] font-semibold text-gray-700">{status === "pending" ? "Nothing waiting" : "Nothing here yet"}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((r) => (
            <div key={r._id} className="rounded-2xl border border-gray-200 bg-white p-4" data-service-request={r.status}>
              <div className="flex gap-4">
                {r.image && (
                  <a href={r.image} target="_blank" rel="noreferrer" className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                    <img src={r.image} alt="" className="h-full w-full object-cover" />
                  </a>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-gray-900">{r.name}</p>
                  <p className="mt-0.5 text-[13px] text-gray-500">
                    {[[r.category, r.subcategory].filter(Boolean).join(" › "), r.price > 0 ? `₹${r.price}` : "No fixed price", r.duration, (r.serviceType || []).map((t) => WHERE[t] || t).join(", ")].filter(Boolean).join(" · ")}
                  </p>
                  {r.description && <p className="mt-2 whitespace-pre-wrap break-words text-[13.5px] text-gray-700">{r.description}</p>}
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-gray-500">
                    <span className="font-medium text-gray-700">{r.providerId ? r.providerId.shopName || r.providerId.ownerName : "Partner removed"}</span>
                    {r.providerId?.city && <span>{r.providerId.city}</span>}
                    {r.providerId?.mobile && <a href={`tel:${r.providerId.mobile}`} className="inline-flex items-center gap-1 hover:text-blue-600"><Phone className="h-3 w-3" /> {r.providerId.mobile}</a>}
                    <span>{new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
                  </p>
                  {r.status === "rejected" && <p className="mt-2 text-[13px] text-rose-600">Reason: {r.rejectionReason}</p>}
                </div>
              </div>

              {r.status === "pending" && (rejecting?.id === r._id ? (
                <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (rejecting.reason.trim()) review(r._id, { status: "rejected", reason: rejecting.reason }); }}>
                  <input autoFocus maxLength={300} value={rejecting.reason} onChange={(e) => setRejecting({ id: r._id, reason: e.target.value })} placeholder="Why not? The partner will read this" aria-label="Reason for rejecting"
                    className="h-10 flex-1 rounded-lg border border-gray-200 px-3 text-[13.5px] outline-none focus:border-blue-500" />
                  <div className="flex gap-2">
                    <button type="submit" disabled={!rejecting.reason.trim() || busyId === r._id} className="h-10 rounded-lg bg-rose-600 px-4 text-[13px] font-semibold text-white disabled:opacity-50">Reject</button>
                    <button type="button" onClick={() => setRejecting(null)} className="h-10 rounded-lg border border-gray-200 px-4 text-[13px] font-semibold text-gray-700">Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="mt-3 flex gap-2">
                  <button type="button" disabled={!!busyId} onClick={() => review(r._id, { status: "approved" })} className="flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                    {busyId === r._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Approve
                  </button>
                  <button type="button" disabled={!!busyId} onClick={() => setRejecting({ id: r._id, reason: "" })} className="flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 px-4 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                    <X className="h-4 w-4" /> Reject
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminServiceRequests;
