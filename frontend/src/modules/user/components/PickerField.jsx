import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useScrollLock } from "@/lib/scrollLock";

const SEARCH_FROM = 9; // a shorter list is seen at a glance

/**
 * A form field that opens its choices in our own sheet. A <select> shows the
 * phone's plain list, which cannot be styled or searched.
 */
const PickerField = ({ label, value, onChange, options = [], placeholder, required }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const buttonRef = useRef(null);
  const sheetRef = useRef(null);
  const chosenRef = useRef(null);
  useScrollLock(open);

  const close = () => { setOpen(false); buttonRef.current?.focus({ preventScroll: true }); };
  const choose = (option) => { onChange(option); close(); };

  useEffect(() => {
    if (!open) return undefined;
    // On the sheet, not the search box: that would bring the keyboard up over the list.
    sheetRef.current?.focus({ preventScroll: true });
    chosenRef.current?.scrollIntoView?.({ block: "center" });
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const searchable = options.length >= SEARCH_FROM;
  const wanted = query.trim().toLowerCase();
  const shown = wanted ? options.filter((o) => String(o).toLowerCase().includes(wanted)) : options;

  return (
    <div className="relative">
      {/* Lets the browser say "fill this in", as it did for the <select>. */}
      <input tabIndex={-1} aria-hidden="true" inputMode="none" required={required} value={value || ""} onChange={() => {}}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
      <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${value || placeholder}`}
        onClick={() => { setQuery(""); setOpen(true); }}
        className={`relative flex w-full items-center gap-2 rounded-xl border bg-slate-50 p-3 text-left text-sm outline-none transition-colors focus-visible:border-blue-500 dark:bg-slate-900 ${open ? "border-blue-500" : "border-slate-200 dark:border-slate-800"}`}>
        <span className={`min-w-0 flex-1 truncate ${value ? "font-medium text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}`}>{value || placeholder}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform dark:text-slate-400 ${open ? "rotate-180" : ""}`} />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}
              className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
              <motion.div ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label}
                initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 32, stiffness: 340 }}
                onClick={(e) => e.stopPropagation()}
                className={`flex w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl outline-none dark:bg-slate-900 sm:rounded-3xl ${searchable ? "h-[75vh] h-[75dvh]" : "max-h-[75vh]"}`}>
                <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
                <div className="flex shrink-0 items-center gap-3 py-2 pl-5 pr-3">
                  <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-slate-900 dark:text-white">{label}</h2>
                  <button type="button" onClick={close} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                {searchable && (
                  <div className="relative mx-5 mb-3 shrink-0">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                    <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label={`Search ${label}`} enterKeyHint="search" autoComplete="off"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-base text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                  </div>
                )}
                <div role="listbox" aria-label={label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                  {!required && value && !wanted && (
                    <button type="button" role="option" aria-selected={false} onClick={() => choose("")}
                      className="flex min-h-12 w-full items-center rounded-xl px-3 py-2.5 text-left text-[15px] text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800">
                      Clear selection
                    </button>
                  )}
                  {shown.map((option, i) => {
                    const chosen = option === value;
                    return (
                      <button key={`${option}-${i}`} ref={chosen ? chosenRef : null} type="button" role="option" aria-selected={chosen} onClick={() => choose(option)}
                        className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] transition-colors ${chosen
                          ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                          : "text-slate-800 hover:bg-slate-50 active:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800 dark:active:bg-slate-800"}`}>
                        <span className="min-w-0 flex-1 break-words">{option}</span>
                        {chosen && <Check className="h-5 w-5 shrink-0" />}
                      </button>
                    );
                  })}
                  {shown.length === 0 && (
                    <p className="px-3 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      {wanted ? `Nothing found for "${query.trim()}"` : "Nothing to choose from yet"}
                    </p>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

export default PickerField;
