import { toast } from "@/hooks/use-toast";
import { startWait } from "@/lib/screenWait";

const LIMIT_MS = 30000;

/** Says what went wrong and what to do about it; nothing after a Cancel. */
export const tellLocationProblem = (err) => {
  if (err?.cancelled) return;
  if (err?.addressFailed) {
    toast({ title: "Location found, but not its address", description: "Please type the address yourself." });
    return;
  }
  toast({
    title: "Could not get your location",
    description: err?.code === 1
      ? "Allow the location permission for RozSewa, then try again."
      : "Turn on location (GPS) on your phone and try again, or type the address.",
    variant: "destructive",
  });
};

/**
 * Runs `job` behind the location loader. The loader always goes: when the job
 * ends, on Cancel, or after half a minute (some phones never answer). `job`
 * gets stopped(), true once a late answer should change nothing.
 */
export const whileLocating = (job, onFail = tellLocationProblem) => {
  document.activeElement?.blur?.(); // the keyboard would cover the loader
  let over = false;
  const finish = (err) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    end();
    if (err) onFail(err);
  };
  const timer = setTimeout(() => finish({ code: 3, message: "took too long" }), LIMIT_MS);
  const end = startWait({
    kind: "location", title: "Getting your location", text: "This can take a few seconds.",
    limit: LIMIT_MS + 1000, onCancel: () => finish({ cancelled: true }),
  });
  Promise.resolve().then(() => job(() => over)).then(() => finish(), (err) => finish(err || {}));
};

/** getCurrentPosition with the loader. It stays until onFound's own work (the address) is done. */
export const locate = (onFound, onFail = tellLocationProblem, options = {}) => {
  let found = false;
  whileLocating(
    async (stopped) => {
      const pos = await new Promise((resolve, reject) => {
        if (!navigator.geolocation) { reject({ code: 2, message: "Geolocation is not supported" }); return; }
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000, ...options });
      });
      if (stopped()) return;
      found = true;
      await onFound(pos, stopped);
    },
    (err) => onFail(found && !err.cancelled ? { addressFailed: true } : err)
  );
};
