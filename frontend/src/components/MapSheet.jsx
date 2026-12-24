import { useEffect, useState } from "react";
import { Loader2, MapPin, X } from "lucide-react";
import { OPEN_MAP, placeText } from "@/lib/openMap";
import { useScrollLock } from "@/lib/scrollLock";

/** The map shown on our own screen inside the phone apps (see lib/openMap). */
const MapSheet = () => {
  const [target, setTarget] = useState(null);
  const [from, setFrom] = useState(null);
  useScrollLock(Boolean(target));

  useEffect(() => {
    const show = (e) => { setFrom(null); setTarget(e.detail); };
    window.addEventListener(OPEN_MAP, show);
    return () => window.removeEventListener(OPEN_MAP, show);
  }, []);

  // With directions asked for, the route is drawn once the phone says where it is.
  useEffect(() => {
    if (!target?.directions || !navigator.geolocation) return undefined;
    let current = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { if (current) setFrom(`${coords.latitude},${coords.longitude}`); },
      () => {},
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
    return () => { current = false; };
  }, [target]);

  if (!target) return null;
  const to = encodeURIComponent(placeText(target.place));
  const src = from
    ? `https://maps.google.com/maps?saddr=${encodeURIComponent(from)}&daddr=${to}&output=embed`
    : `https://maps.google.com/maps?q=${to}&z=15&output=embed`;

  return (
    <div role="dialog" aria-modal="true" aria-label="Map" className="fixed inset-0 z-[9000] flex flex-col bg-white pt-[env(safe-area-inset-top)] dark:bg-slate-950">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 px-4 dark:border-slate-800">
        <MapPin className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
        <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-slate-900 dark:text-white">
          {target.label || (typeof target.place === "string" ? target.place : "Location")}
        </p>
        <button type="button" onClick={() => setTarget(null)} aria-label="Close map"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
          <X className="h-5 w-5" />
        </button>
      </div>
      {/* No popups or top navigation: the map's own links lead to the Maps app,
          which is the page that could not be opened. */}
      <div className="relative flex-1">
        <Loader2 aria-hidden="true" className="absolute left-1/2 top-1/2 -ml-4 -mt-4 h-8 w-8 animate-spin text-blue-600 dark:text-blue-400" />
        <iframe key={src} title="Map" src={src} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer-when-downgrade" className="absolute inset-0 h-full w-full border-0" />
      </div>
    </div>
  );
};

export default MapSheet;
