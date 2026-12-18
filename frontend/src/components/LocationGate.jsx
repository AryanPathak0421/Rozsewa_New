import React, { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import {
  MapPin,
  Navigation,
  AlertTriangle,
  Loader2,
  X,
  Search,
  MapPin as MapPinIcon,
  LocateFixed,
  ShieldCheck,
  RotateCcw,
} from "lucide-react";
import { useJsApiLoader } from "@react-google-maps/api";

const libraries = ["places"];

// Customer mobile numbers for which the "Set Your Location" prompt is skipped.
const LOCATION_GATE_BYPASS_MOBILES = ["6268455485"];

const POPULAR_CITIES = ["Indore", "Lucknow", "Delhi", "Mumbai", "Bangalore", "Pune"];

// Shared entrance for each step of the gate.
const stepMotion = {
  initial: { opacity: 0, y: 16, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", damping: 24, stiffness: 260 } },
  exit: { opacity: 0, y: -12, scale: 0.98, transition: { duration: 0.18 } },
};
const rise = (delay) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.35 } });

const LocationGate = () => {
  // ============================================================================
  // SENIOR SDE NOTE: LOCATION GATE BYPASS TOGGLE
  // Set BYPASS_LOCATION_GATE = true to skip location prompt and go directly to Home.
  // Set BYPASS_LOCATION_GATE = false to revert back to original location gate flow.
  // ============================================================================
  const BYPASS_LOCATION_GATE = false;

  const { user, userLocation, detectLocation, setUserCity } = useAuth();
  // Accounts that never see the location prompt (everyone else is unchanged).
  const skipsGate = LOCATION_GATE_BYPASS_MOBILES.includes(user?.mobile);
  const [status, setStatus] = useState("prompt"); // 'prompt' | 'checking' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState("");
  const [manualCity, setManualCity] = useState("");
  const [suggestions, setSuggestions] = useState([]);

  const autocompleteService = React.useRef(null);

  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries,
  });

  useEffect(() => {
    if (isLoaded && window.google && !autocompleteService.current) {
      autocompleteService.current =
        new window.google.maps.places.AutocompleteService();
    }
  }, [isLoaded]);

  const handleCityInput = async (val) => {
    setManualCity(val);
    if (!val.trim()) {
      setSuggestions([]);
      return;
    }

    try {
      // Use Nominatim as a reliable free fallback for city search
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val)}&countrycodes=in&limit=5`,
      );
      const data = await res.json();
      if (data && data.length > 0) {
        const formatted = data.map((item) => ({
          place_id: item.place_id,
          description: item.display_name,
        }));
        setSuggestions(formatted);
      } else {
        setSuggestions([]);
      }
    } catch (err) {
      console.error("Autocomplete error:", err);
      setSuggestions([]);
    }
  };

  const handleSelectSuggestion = (suggestion) => {
    // Nominatim's description is a full address ("Indore, Indore District,
    // Madhya Pradesh, India") — the backend's city filter only matches
    // against the plain city name, so only the first segment is usable.
    const cityName = suggestion.description.split(",")[0].trim();
    setManualCity(suggestion.description);
    setSuggestions([]);
    sessionStorage.setItem("rozsewa_user_city", cityName);
    sessionStorage.setItem("location_gate_passed", "true");
    // AuthContext only reads sessionStorage once, at mount — without this,
    // userCity/userLocation both stay empty for the rest of the session, so
    // every provider search (ShopListing's fetchProviders) sends neither lat/
    // lng nor city and falls back to matching providers nationwide, not just
    // the city shown in the header.
    setUserCity(cityName);
    setStatus("success");
  };

  const handleSkip = () => {
    sessionStorage.removeItem("rozsewa_user_city");
    sessionStorage.setItem("location_gate_passed", "true");
    sessionStorage.setItem("location_gate_skipped", "true");
    setStatus("success");
  };

  const handleManualSubmit = () => {
    if (manualCity.trim()) {
      const cityName = manualCity.trim();
      sessionStorage.setItem("rozsewa_user_city", cityName);
      sessionStorage.setItem("location_gate_passed", "true");
      // See handleSelectSuggestion — the context state, not just
      // sessionStorage, has to be updated for provider searches to actually
      // filter by it.
      setUserCity(cityName);
      setStatus("success");
    }
  };

  const performDetection = async (isSilent = false) => {
    if (!isSilent) {
      setStatus("checking");
    }
    setErrorMsg("");
    try {
      await detectLocation();
      localStorage.setItem("location_gate_passed", "true");
      setStatus("success");
    } catch (err) {
      console.error("Location detection error:", err);
      let msg = "Could not fetch your location.";
      if (err.code === 1) {
        msg =
          "Location permission denied. Please allow location access in your browser/device settings to use RozSewa.";
      } else if (err.code === 2) {
        msg =
          "Location unavailable. Please make sure your GPS is turned on and your device has a clear signal.";
      } else if (err.code === 3) {
        msg = "Location request timed out. Please try again.";
      }
      setErrorMsg(msg);
      setStatus("error");
    }
  };

  useEffect(() => {
    const savedCity = sessionStorage.getItem("rozsewa_user_city");
    const savedLoc = sessionStorage.getItem("rozsewa_user_location");
    if (
      sessionStorage.getItem("location_gate_passed") === "true" ||
      userLocation ||
      savedLoc ||
      savedCity
    ) {
      if (
        (userLocation || savedLoc || savedCity) &&
        sessionStorage.getItem("location_gate_passed") !== "true"
      ) {
        sessionStorage.setItem("location_gate_passed", "true");
      }
      setStatus("success");
    } else {
      setStatus("prompt");
    }
  }, []); // Empty dependency array prevents infinite loop

  if (BYPASS_LOCATION_GATE || skipsGate || status === "success") {
    return <Outlet />;
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center overflow-hidden bg-gradient-to-b from-blue-50 via-white to-white dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 sm:items-center sm:p-6">
      {/* Soft moving background */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-blue-400/20 blur-3xl dark:bg-blue-500/10"
        animate={{ x: [0, 40, 0], y: [0, 30, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -right-24 top-40 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl dark:bg-emerald-500/10"
        animate={{ x: [0, -30, 0], y: [0, -20, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.12]"
        style={{ backgroundImage: "radial-gradient(circle, rgba(100,116,139,0.35) 1px, transparent 1px)", backgroundSize: "22px 22px", maskImage: "linear-gradient(to bottom, black, transparent 70%)", WebkitMaskImage: "linear-gradient(to bottom, black, transparent 70%)" }} />

      <motion.div
        layout
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", damping: 26, stiffness: 240 }}
        className="relative w-full max-w-md overflow-hidden rounded-t-[28px] bg-white px-6 pb-8 pt-6 shadow-[0_-10px_40px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800 sm:rounded-[28px] sm:shadow-2xl"
      >
        <AnimatePresence mode="wait">
        {status === "prompt" ? (
          <motion.div key="prompt" {...stepMotion} className="flex flex-col items-center text-center">
            <button
              onClick={handleSkip}
              aria-label="Skip for now"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Pin drops onto a little map, with ripples where it lands */}
            <div className="relative mb-5 mt-2 h-28 w-28">
              <div className="absolute inset-0 rounded-full bg-gradient-to-br from-blue-50 to-indigo-50 ring-1 ring-blue-100 dark:from-blue-500/10 dark:to-indigo-500/10 dark:ring-blue-500/20" />
              {[0, 0.8].map((d) => (
                <motion.span key={d}
                  className="absolute left-1/2 top-[68%] h-6 w-14 -translate-x-1/2 rounded-[50%] border-2 border-blue-400/60"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: [0.4, 1.6], opacity: [0.8, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, delay: 0.6 + d, ease: "easeOut" }}
                />
              ))}
              <motion.span
                className="absolute left-1/2 top-[70%] h-2 w-8 -translate-x-1/2 rounded-[50%] bg-slate-900/15 dark:bg-black/40"
                initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.45 }}
              />
              <motion.div
                className="absolute left-1/2 top-3 -translate-x-1/2"
                initial={{ y: -60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: "spring", damping: 9, stiffness: 180, delay: 0.15 }}
              >
                <motion.div animate={{ y: [0, -5, 0] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 1.2 }}>
                  <MapPin className="h-14 w-14 fill-blue-600 text-white drop-shadow-lg dark:text-slate-900" strokeWidth={1.5} />
                </motion.div>
              </motion.div>
            </div>

            <motion.h2 {...rise(0.2)} className="text-[22px] font-semibold tracking-tight text-slate-900 dark:text-white">
              Where do you need service?
            </motion.h2>
            <motion.p {...rise(0.27)} className="mt-1.5 max-w-xs text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              We'll show trusted experts and helpers near you.
            </motion.p>

            <motion.button
              {...rise(0.34)}
              whileTap={{ scale: 0.98 }}
              onClick={() => performDetection(false)}
              className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-[15px] font-semibold text-white shadow-lg shadow-blue-600/25 transition-colors hover:bg-blue-700"
            >
              <LocateFixed className="h-5 w-5" />
              Use my current location
            </motion.button>

            <motion.div {...rise(0.4)} className="my-4 flex w-full items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-[12px] font-medium text-slate-400">or enter your city</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </motion.div>

            <motion.div {...rise(0.46)} className="relative w-full">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search for your city"
                value={manualCity}
                onChange={(e) => handleCityInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleManualSubmit()}
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-20 text-[15px] text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                onClick={handleManualSubmit}
                disabled={!manualCity.trim()}
                className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 rounded-lg bg-slate-900 px-3.5 text-[13px] font-semibold text-white transition-opacity hover:bg-slate-800 disabled:opacity-30 dark:bg-white dark:text-slate-900"
              >
                Set
              </button>

              {/* Autocomplete Suggestions Dropdown */}
              <AnimatePresence>
              {suggestions.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                  className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion.place_id}
                      onClick={() => handleSelectSuggestion(suggestion)}
                      className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-[14px] text-slate-700 transition-colors last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <MapPinIcon className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">{suggestion.description}</span>
                    </button>
                  ))}
                </motion.div>
              )}
              </AnimatePresence>
            </motion.div>

            {/* Popular cities */}
            <motion.div {...rise(0.52)} className="mt-4 w-full text-left">
              <p className="mb-2 text-[12px] font-medium text-slate-500 dark:text-slate-400">Popular cities</p>
              <div className="flex flex-wrap gap-2">
                {POPULAR_CITIES.map((city, i) => (
                  <motion.button
                    key={city}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.56 + i * 0.04 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleSelectSuggestion({ place_id: city, description: city })}
                    className="rounded-full border border-slate-200 px-3.5 py-1.5 text-[13px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
                  >
                    {city}
                  </motion.button>
                ))}
              </div>
            </motion.div>

            <motion.p {...rise(0.6)} className="mt-5 flex items-center gap-1.5 text-[12px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Used only to find services near you
            </motion.p>
          </motion.div>
        ) : status === "checking" ? (
          <motion.div key="checking" {...stepMotion} className="flex flex-col items-center text-center">
            {/* Radar sweep */}
            <div className="relative mb-6 mt-2 h-32 w-32">
              <div className="absolute inset-0 rounded-full bg-blue-50 ring-1 ring-blue-100 dark:bg-blue-500/10 dark:ring-blue-500/20" />
              <div className="absolute inset-5 rounded-full ring-1 ring-blue-200/70 dark:ring-blue-500/20" />
              <div className="absolute inset-10 rounded-full ring-1 ring-blue-200/70 dark:ring-blue-500/20" />
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{ background: "conic-gradient(from 0deg, rgba(37,99,235,0) 0deg, rgba(37,99,235,0) 270deg, rgba(37,99,235,0.35) 360deg)" }}
                animate={{ rotate: 360 }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
              />
              {[
                { top: "22%", left: "70%", d: 0.3 },
                { top: "64%", left: "24%", d: 0.9 },
                { top: "72%", left: "68%", d: 1.4 },
              ].map((dot) => (
                <motion.span key={dot.d} className="absolute h-2 w-2 rounded-full bg-emerald-500"
                  style={{ top: dot.top, left: dot.left }}
                  animate={{ scale: [0, 1.2, 1], opacity: [0, 1, 0.8] }}
                  transition={{ duration: 1.6, repeat: Infinity, delay: dot.d }}
                />
              ))}
              <div className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/40">
                <Navigation className="h-6 w-6" />
              </div>
            </div>

            <h2 className="text-[22px] font-semibold tracking-tight text-slate-900 dark:text-white">
              Finding your location
              <motion.span animate={{ opacity: [0, 1, 0] }} transition={{ duration: 1.2, repeat: Infinity }}>…</motion.span>
            </h2>
            <p className="mt-1.5 max-w-xs text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              Matching you with the nearest and best service partners.
            </p>

            <div className="mt-5 w-full rounded-xl bg-blue-50 p-3.5 text-left dark:bg-blue-500/10">
              <p className="flex items-start gap-2 text-[13px] font-medium text-blue-800 dark:text-blue-300">
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
                Please tap “Allow” when your phone asks for location access.
              </p>
              <p className="mt-1.5 pl-6 text-[12.5px] leading-relaxed text-blue-700/80 dark:text-blue-300/80">
                हमें आपके आस-पास की सेवाएं दिखाने के लिए आपकी लोकेशन की आवश्यकता है। कृपया लोकेशन एक्सेस की अनुमति दें।
              </p>
            </div>

            <button onClick={handleSkip} className="mt-4 text-[13px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">
              Skip for now
            </button>
          </motion.div>
        ) : (
          <motion.div key="error" {...stepMotion} className="flex flex-col items-center text-center">
            <motion.div
              initial={{ rotate: 0 }}
              animate={{ rotate: [0, -10, 10, -6, 6, 0] }}
              transition={{ duration: 0.6, delay: 0.15 }}
              className="mb-5 mt-2 flex h-20 w-20 items-center justify-center rounded-full bg-rose-50 ring-8 ring-rose-50/50 dark:bg-rose-500/10 dark:ring-rose-500/5"
            >
              <AlertTriangle className="h-9 w-9 text-rose-500" />
            </motion.div>

            <h2 className="text-[22px] font-semibold tracking-tight text-slate-900 dark:text-white">
              We couldn't get your location
            </h2>
            <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
              {errorMsg}
            </p>

            <div className="mt-5 w-full rounded-xl bg-slate-50 p-4 text-left dark:bg-slate-950">
              <p className="mb-2 text-[13px] font-semibold text-slate-900 dark:text-white">How to allow location</p>
              <ol className="space-y-2 text-[13px] text-slate-600 dark:text-slate-400">
                {[
                  "Tap the lock or settings icon next to the address bar.",
                  <>Set Location to <strong className="text-slate-900 dark:text-white">Allow</strong>.</>,
                  "Come back and tap Try again.",
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-semibold text-white">{i + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={performDetection}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-[15px] font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-700"
            >
              <RotateCcw className="h-4 w-4" />
              Try again / पुनः प्रयास करें
            </motion.button>
            <button
              onClick={() => { setErrorMsg(""); setStatus("prompt"); }}
              className="mt-2 h-11 w-full rounded-xl text-[14px] font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Enter my city instead
            </button>
          </motion.div>
        )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

export default LocationGate;
