import { motion } from "framer-motion";
import { ChevronRight, Clock, Eye, EyeOff, Gift, Loader2, Pencil, Trash2, X } from "lucide-react";
import ServiceVisual from "@/components/ServiceVisual";

export const SERVICE_TYPE_LABEL = { home: "Home visit", shop: "Shop visit", "24x7": "24x7" };

const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const typesOf = (v) => (Array.isArray(v) ? v : [v]).filter(Boolean);

const card = "flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-white/[0.04]";
const action = "flex h-11 flex-1 items-center justify-center gap-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 disabled:opacity-50";
const plain = "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5";
const danger = "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10";
const Actions = ({ children }) => (
  <div className="mt-auto flex divide-x divide-slate-100 border-t border-slate-100 dark:divide-white/[0.07] dark:border-white/[0.07]">{children}</div>
);

/** What the customer pays. A price set before the category moved to leads still
 *  shows on the shop page, so the partner sees it too. */
export const ServicePrice = ({ s, leadBased }) => (
  <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
    {(!leadBased || s.price > 0) && <span className="text-[15px] font-semibold text-slate-900 dark:text-white">{rupees(s.price)}</span>}
    {s.discountPercent > 0 && (
      <>
        <span className="text-[12.5px] text-slate-500 line-through dark:text-slate-400">{rupees(s.originalPrice)}</span>
        <span className="text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">{s.discountPercent}% off</span>
      </>
    )}
    {leadBased && <span className="text-[12.5px] font-medium text-violet-700 dark:text-violet-300">You get leads</span>}
  </span>
);

export const MyServiceCard = ({ s, categoryName, leadBased, canEdit, busy, onOpen, onEdit, onToggle, onRemove }) => (
  <article className={card}>
    <button type="button" onClick={onOpen} className="flex min-w-0 items-center gap-3 p-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:hover:bg-white/[0.03]">
      <span className={`h-[76px] w-[76px] shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-white/10 ${s.visible ? "" : "opacity-60 grayscale"}`}>
        <ServiceVisual src={s.image} name={s.name} hint={`${s.description || ""} ${categoryName}`} iconClassName="h-7 w-7" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[15px] font-semibold leading-snug text-slate-900 dark:text-white">{s.name}</span>
        <span className="mt-1 block"><ServicePrice s={s} leadBased={leadBased} /></span>
        <span className="mt-1 flex min-w-0 items-center gap-1 text-[12.5px] text-slate-500 dark:text-slate-400">
          {s.duration && <><Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="shrink-0">{s.duration}</span></>}
          {s.duration && s.subcategory && <span aria-hidden="true">·</span>}
          {s.subcategory && <span className="truncate">{s.subcategory}</span>}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
    </button>
    {canEdit && (
      <Actions>
        <button type="button" onClick={onEdit} aria-label={`Edit ${s.name}`} className={`${action} ${plain}`}><Pencil className="h-4 w-4" /> Edit</button>
        <button type="button" onClick={onToggle} disabled={busy} aria-label={s.visible ? `Hide ${s.name}` : `Show ${s.name}`} className={`${action} ${plain}`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : s.visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {s.visible ? "Hide" : "Show"}
        </button>
        <button type="button" onClick={onRemove} aria-label={`Remove ${s.name}`} className={`${action} ${danger}`}><Trash2 className="h-4 w-4" /> Remove</button>
      </Actions>
    )}
  </article>
);

const COMBO_STATUS = {
  approved: ["Live", "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"],
  rejected: ["Not approved", "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300"],
  pending: ["Being checked", "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"],
};

export const MyComboCard = ({ c, canEdit, onEdit, onRemove }) => {
  const services = (c.services || []).filter(Boolean);
  const apart = services.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
  // Only when every service has a price can the two be compared.
  const saves = services.length > 0 && services.every((s) => Number(s.price) > 0) ? apart - Number(c.price) : 0;
  // A Sewak's combos come from admin and carry no approval of their own.
  const status = canEdit ? COMBO_STATUS[c.status] || COMBO_STATUS.pending : null;
  return (
    <article className={card}>
      <div className="flex gap-3 p-3">
        <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
          {c.image ? <img src={c.image} alt="" className="h-full w-full object-cover" /> : <Gift className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1 text-left">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-slate-900 dark:text-white">{c.name}</h3>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-[15px] font-semibold text-slate-900 dark:text-white">{rupees(c.price)}</span>
            {saves > 0 && <>
              <span className="text-[12.5px] text-slate-500 line-through dark:text-slate-400">{rupees(apart)}</span>
              <span className="text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">Saves {rupees(saves)}</span>
            </>}
          </p>
          {status && <span className={`mt-1.5 inline-block rounded-md px-1.5 py-0.5 text-[11.5px] font-medium ${status[1]}`}>{status[0]}</span>}
        </div>
      </div>
      <div className="space-y-0.5 px-3 pb-3 text-left text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
        <p>{services.map((s) => s.name).join(" + ")}</p>
        {typesOf(c.serviceType).length > 0 && <p data-combo-types>{typesOf(c.serviceType).map((t) => SERVICE_TYPE_LABEL[t] || t).join(" · ")}</p>}
      </div>
      {canEdit && (
        <Actions>
          <button type="button" onClick={onEdit} aria-label={`Edit ${c.name}`} className={`${action} ${plain}`}><Pencil className="h-4 w-4" /> Edit</button>
          <button type="button" onClick={onRemove} aria-label={`Remove ${c.name}`} className={`${action} ${danger}`}><Trash2 className="h-4 w-4" /> Remove</button>
        </Actions>
      )}
    </article>
  );
};

export const EmptyCard = ({ icon: Icon, title, text, children }) => (
  <div className="col-span-full flex flex-col items-center rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-white/15">
    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300"><Icon className="h-6 w-6" strokeWidth={1.8} /></span>
    <h3 className="mt-3 text-[16px] font-semibold text-slate-900 dark:text-white">{title}</h3>
    <p className="mt-1 max-w-xs text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">{text}</p>
    {children}
  </div>
);

const Row = ({ label, children }) => (
  <div className="flex items-start justify-between gap-4 py-3">
    <dt className="shrink-0 text-[13.5px] text-slate-500 dark:text-slate-400">{label}</dt>
    <dd className="min-w-0 text-right text-[14px] font-medium text-slate-900 dark:text-white">{children}</dd>
  </div>
);

/** Everything a customer sees about one service. */
export const ServiceDetailSheet = ({ s, categoryName, leadBased, canEdit, onEdit, onClose }) => (
  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
    className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
    <motion.div role="dialog" aria-modal="true" aria-label={s.name} onClick={(e) => e.stopPropagation()}
      initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} transition={{ type: "tween", duration: 0.2 }}
      className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white dark:bg-slate-900 sm:rounded-3xl">
      <div className="relative h-44 shrink-0 bg-slate-100 dark:bg-white/10">
        <ServiceVisual src={s.image} name={s.name} hint={`${s.description || ""} ${categoryName}`} iconClassName="h-12 w-12" />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"><X className="h-5 w-5" /></button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-2 pt-4 text-left">
        <h2 className="text-[19px] font-semibold leading-snug text-slate-900 dark:text-white">{s.name}</h2>
        {s.description && s.description.trim() !== String(s.name).trim() && <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">{s.description}</p>}
        <dl className="mt-3 divide-y divide-slate-100 dark:divide-white/[0.07]">
          <Row label="Price"><span className="flex justify-end"><ServicePrice s={s} leadBased={leadBased} /></span></Row>
          {s.duration && <Row label="Time it takes">{s.duration}</Row>}
          {typesOf(s.serviceType).length > 0 && <Row label="Where">{typesOf(s.serviceType).map((t) => SERVICE_TYPE_LABEL[t] || t).join(", ")}</Row>}
          <Row label="Category">{[s.category || categoryName, s.subcategory].filter(Boolean).join(" · ")}</Row>
          {canEdit && <Row label="Customers">{s.visible ? "Can see and book it" : "Hidden, sold only inside combos"}</Row>}
        </dl>
      </div>
      <div className="flex shrink-0 gap-3 border-t border-slate-100 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 dark:border-white/[0.07]">
        <button type="button" onClick={onClose} className="h-12 flex-1 rounded-xl border border-slate-200 text-[14.5px] font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-white/15 dark:text-white dark:hover:bg-white/5">Close</button>
        {canEdit && <button type="button" onClick={onEdit} className="h-12 flex-1 rounded-xl bg-blue-600 text-[14.5px] font-semibold text-white transition-colors hover:bg-blue-700">Edit</button>}
      </div>
    </motion.div>
  </motion.div>
);
