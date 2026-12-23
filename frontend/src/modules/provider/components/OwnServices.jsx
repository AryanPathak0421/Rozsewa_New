import { useCallback, useEffect, useState } from "react";
import { Camera, Clock, Loader2, Plus, Trash2, X, XCircle } from "lucide-react";
import API from "@/lib/api";
import { useToast } from "@/components/ui/use-toast";
import { useScrollLock } from "@/lib/scrollLock";

const FIELD = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[14px] text-slate-900 outline-none focus:border-blue-500 dark:border-white/15 dark:bg-white/[0.04] dark:text-white";
const LABEL = "mb-1.5 block text-[13px] font-medium text-slate-600 dark:text-slate-300";
const EMPTY = { name: "", subcategory: "", description: "", price: "", duration: "", serviceType: ["home"], image: "" };

/** The form for a service RozSewa's list does not have. */
const OwnServiceSheet = ({ leadBased, subcategories, durations, typeOptions, onClose, onSent }) => {
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  useScrollLock(true);
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setError(""); };

  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { compressImage } = await import("@/lib/imageCompression");
      const body = new FormData();
      body.append("image", await compressImage(file, 800, 800, 0.7));
      const { data } = await API.post("/upload", body, { headers: { "Content-Type": "multipart/form-data" } });
      set({ image: data.url });
    } catch (err) {
      setError(err.response?.data?.message || "The photo could not be uploaded. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (form.name.trim().length < 3) return setError("Write the service name (at least 3 letters).");
    if (!leadBased && !(Number(form.price) >= 1)) return setError("Enter your price for this service.");
    if (!leadBased && !form.duration) return setError("Choose how long the job takes.");
    if (!form.serviceType.length) return setError("Choose where you do this service.");
    setSending(true);
    try {
      await API.post("/services/requests", form);
      toast({ title: "Sent for approval", description: "It goes on sale once RozSewa approves it." });
      onSent();
    } catch (err) {
      setError(err.response?.data?.message || "Could not send it. Check your connection and try again.");
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[999] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <form onSubmit={send} noValidate onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add your own service" data-own-service-form
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white dark:bg-slate-900 sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 dark:border-white/10">
          <div>
            <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white">Add your own service</h3>
            <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">Customers see it after RozSewa approves it.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-left">
          <div>
            <label className={LABEL} htmlFor="own-name">Service name</label>
            <input id="own-name" maxLength={60} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Chimney deep cleaning" className={FIELD} />
          </div>
          {subcategories.length > 0 && (
            <div>
              <label className={LABEL} htmlFor="own-sub">Subcategory (optional)</label>
              <select id="own-sub" value={form.subcategory} onChange={(e) => set({ subcategory: e.target.value })} className={FIELD}>
                <option value="">None of these</option>
                {subcategories.map((s) => <option key={s._id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
          )}
          {!leadBased && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL} htmlFor="own-price">Your price (₹)</label>
                <input id="own-price" type="number" inputMode="numeric" min="1" value={form.price} onChange={(e) => set({ price: e.target.value })} placeholder="499" className={FIELD} />
              </div>
              <div>
                <label className={LABEL} htmlFor="own-time">Time taken</label>
                <select id="own-time" value={form.duration} onChange={(e) => set({ duration: e.target.value })} className={FIELD}>
                  <option value="">Choose</option>
                  {durations.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
          )}
          <div>
            <p className={LABEL}>Where you do it</p>
            <div className="flex flex-wrap gap-2">
              {typeOptions.map((t) => {
                const on = form.serviceType.includes(t.id);
                return (
                  <button key={t.id} type="button" aria-pressed={on}
                    onClick={() => set({ serviceType: on ? form.serviceType.filter((x) => x !== t.id) : [...form.serviceType, t.id] })}
                    className={`h-10 rounded-full border px-4 text-[13px] font-medium ${on ? "border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-200" : "border-slate-200 text-slate-600 dark:border-white/15 dark:text-slate-300"}`}>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className={LABEL} htmlFor="own-about">What you do (optional)</label>
            <textarea id="own-about" rows={3} maxLength={500} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="What is included in this service" className={FIELD} />
          </div>
          <div>
            <p className={LABEL}>Photo (optional)</p>
            <label className="flex h-32 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 dark:border-white/15 dark:bg-white/[0.04]">
              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={upload} disabled={uploading} />
              {uploading ? <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                : form.image ? <img src={form.image} alt="Your service" className="h-full w-full object-cover" />
                  : <span className="flex items-center gap-2 text-[13px] text-slate-500"><Camera className="h-4 w-4" /> Add a photo of your work</span>}
            </label>
          </div>
        </div>

        <div className="border-t border-slate-100 p-4 dark:border-white/10">
          {error && <p role="alert" className="mb-3 text-[13px] font-medium text-rose-600">{error}</p>}
          <button type="submit" disabled={sending || uploading} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-[15px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {sending && <Loader2 className="h-4 w-4 animate-spin" />} {sending ? "Sending…" : "Send for approval"}
          </button>
        </div>
      </form>
    </div>
  );
};

/**
 * A partner's own services, the ones RozSewa's list does not have: a way to
 * add one, and those still waiting for approval or not approved.
 */
const OwnServices = ({ leadBased, subcategories = [], durations, typeOptions }) => {
  const { toast } = useToast();
  const [requests, setRequests] = useState([]);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(null);

  const load = useCallback(() => {
    API.get("/services/requests").then(({ data }) => setRequests(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (id) => {
    setRemoving(id);
    try {
      await API.delete(`/services/requests/${id}`);
      setRequests((list) => list.filter((r) => r._id !== id));
    } catch (err) {
      toast({ title: "Could not remove it", description: err.response?.data?.message || "Please try again.", variant: "destructive" });
      load();
    } finally {
      setRemoving(null);
    }
  };

  return (
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-white/10 dark:bg-white/[0.04]" data-own-services>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Your service not in the list?</h2>
          <p className="mt-0.5 text-[13px] leading-snug text-slate-500 dark:text-slate-400">Add your own. It goes on sale after approval.</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-[14px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-white/15 dark:text-white dark:hover:bg-white/10">
          <Plus className="h-4 w-4" /> Add own
        </button>
      </div>

      {requests.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100 dark:divide-white/10 dark:border-white/10">
          {requests.map((r) => {
            const no = r.status === "rejected";
            return (
              <li key={r._id} className="flex items-start gap-3 py-3 last:pb-0" data-own-service={r.status}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-slate-900 dark:text-white">{r.name}{r.price > 0 && <span className="text-slate-500"> · ₹{r.price}</span>}</p>
                  <p className={`mt-0.5 flex items-center gap-1 text-[13px] ${no ? "text-rose-600" : "text-amber-700 dark:text-amber-400"}`}>
                    {no ? <XCircle className="h-3.5 w-3.5 shrink-0" /> : <Clock className="h-3.5 w-3.5 shrink-0" />}
                    {no ? `Not approved: ${r.rejectionReason}` : "Waiting for approval"}
                  </p>
                </div>
                <button type="button" onClick={() => remove(r._id)} disabled={removing === r._id} aria-label={`Remove ${r.name}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-white/10">
                  {removing === r._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {open && (
        <OwnServiceSheet leadBased={leadBased} subcategories={subcategories} durations={durations} typeOptions={typeOptions}
          onClose={() => setOpen(false)} onSent={() => { setOpen(false); load(); }} />
      )}
    </section>
  );
};

export default OwnServices;
