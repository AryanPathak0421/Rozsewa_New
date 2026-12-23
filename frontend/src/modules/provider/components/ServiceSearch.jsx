import { Search, X } from "lucide-react";

/** Services whose name or subcategory has every word typed. */
export const matchServices = (services = [], query = "") => {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return services;
  return services.filter((s) => {
    const text = `${s?.name || ""} ${s?.subcategory || ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
};

/** The search box above a list of services to pick from. */
const ServiceSearch = ({ value, onChange, placeholder = "Search a service" }) => (
  <div className="relative">
    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    <input
      type="text"
      inputMode="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      data-service-search
      className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-11 text-[14.5px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 dark:border-white/15 dark:bg-white/[0.04] dark:text-white"
    />
    {value && (
      <button type="button" onClick={() => onChange("")} aria-label="Clear search"
        className="absolute right-0 top-0 flex h-12 w-11 items-center justify-center text-slate-400">
        <X className="h-4 w-4" />
      </button>
    )}
  </div>
);

export default ServiceSearch;
