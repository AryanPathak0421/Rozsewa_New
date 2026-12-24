import { createPortal } from "react-dom";
import { IndianRupee, MapPin, Send } from "lucide-react";
import { useScrollLock } from "@/lib/scrollLock";
import { useScreenWait } from "@/lib/screenWait";

const ICONS = { location: MapPin, payment: IndianRupee, send: Send };

/** Covers the whole screen while something the user asked for is on its way (lib/screenWait). */
const ScreenLoader = () => {
  const wait = useScreenWait();
  useScrollLock(Boolean(wait));
  if (!wait) return null;
  const Icon = ICONS[wait.kind] || Send;
  return createPortal(
    // Taps are blocked at once; it fades in a moment later, so a quick answer does not flash.
    <div className="fixed inset-0 z-[100000] flex animate-in items-center justify-center bg-black/50 p-6 fade-in delay-150 duration-200 fill-mode-backwards">
      <div role="alertdialog" aria-modal="true" aria-label={wait.title} aria-busy="true" className="w-full max-w-[280px] rounded-3xl bg-white px-6 pb-4 pt-7 text-center shadow-2xl dark:bg-slate-900">
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
          <span aria-hidden="true" className="absolute inset-0 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600 dark:border-slate-700 dark:border-t-blue-400" />
          <Icon className="h-6 w-6 text-blue-600 dark:text-blue-400" />
        </div>
        <p className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{wait.title}</p>
        <p className={`mt-1 text-sm text-slate-600 dark:text-slate-300 ${wait.onCancel ? "" : "mb-3"}`}>{wait.text}</p>
        {wait.onCancel && (
          <button type="button" onClick={wait.onCancel} className="mt-3 h-11 w-full rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            Cancel
          </button>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ScreenLoader;
