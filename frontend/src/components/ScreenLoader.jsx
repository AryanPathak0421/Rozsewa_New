import { createPortal } from "react-dom";
import { MapPin } from "lucide-react";
import { useScrollLock } from "@/lib/scrollLock";

/** Covers the whole screen while the phone's location is being found. */
const ScreenLoader = ({ show, title, text, onCancel }) => {
  useScrollLock(Boolean(show));
  if (!show) return null;
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-6">
      <div role="alertdialog" aria-modal="true" aria-label={title} aria-busy="true" className="w-full max-w-[280px] rounded-3xl bg-white px-6 pb-4 pt-7 text-center shadow-2xl dark:bg-slate-900">
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
          <span aria-hidden="true" className="absolute inset-0 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600 dark:border-slate-700 dark:border-t-blue-400" />
          <MapPin className="h-6 w-6 text-blue-600 dark:text-blue-400" />
        </div>
        <p className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{title}</p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{text}</p>
        <button type="button" onClick={onCancel} className="mt-3 h-11 w-full rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
          Cancel
        </button>
      </div>
    </div>,
    document.body
  );
};

export default ScreenLoader;
