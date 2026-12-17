import { WifiOff } from "lucide-react";

/**
 * Shown in place of a list or figure that could not be loaded.
 *
 * Without it a failed request looked like an empty account: "No bookings
 * found", a wallet of ₹0.
 */
const LoadError = ({ what, onRetry }) => (
  <div role="alert" className="flex flex-col items-center justify-center gap-3 py-14 px-6 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl bg-slate-50 dark:bg-slate-900">
    <WifiOff className="h-10 w-10 text-slate-400" />
    <div>
      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Could not load {what}</p>
      <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">Please check your internet connection and try again.</p>
    </div>
    <button type="button" onClick={onRetry} className="rounded-full bg-blue-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-blue-700 active:scale-95 transition-all">
      Try again
    </button>
  </div>
);

export default LoadError;
