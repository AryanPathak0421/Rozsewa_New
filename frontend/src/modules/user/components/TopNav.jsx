import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MapPin, ChevronDown, Bell, User, Moon, Sun, Home, Store, ClipboardList, Heart, Maximize2, Minimize2, Wallet as WalletIcon, LocateFixed, Search, Check, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { GoogleMap, useJsApiLoader, MarkerF } from "@react-google-maps/api";
import API from "@/lib/api";
import LanguageSwitcher from "@/components/LanguageSwitcher";

const navLinks = [
  { label: "Home", path: "/", icon: Home },
  { label: "Services", path: "/shops", icon: Store },
  { label: "Bookings", path: "/my-bookings", icon: ClipboardList },
  { label: "Favorites", path: "/favorites", icon: Heart },
];

const TopNav = () => {
  const [showLocationModal, setShowLocationModal] = useState(false);
  const { user, detectLocation } = useAuth();
  const [city, setCity] = useState(() => {
    const skipped = sessionStorage.getItem("location_gate_skipped") === "true";
    if (user && user.city && !skipped) return user.city;
    return sessionStorage.getItem("rozsewa_user_city") || "Select Location";
  });
  const [dynamicCities, setDynamicCities] = useState(["Lucknow", "Delhi", "Mumbai", "Bangalore", "Pune", "Hyderabad", "Kolkata", "Chennai"]);

const libraries = ['places'];

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries
  });
  
  // Where the map opens: the place picked this session, else the account's
  // saved location. It used to be fixed on Lucknow for everyone.
  const savedCoords = () => {
    try {
      const s = JSON.parse(sessionStorage.getItem("rozsewa_user_location") || "null");
      if (s && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))) return { lat: Number(s.lat), lng: Number(s.lng) };
    } catch { /* unreadable: fall through */ }
    const c = user?.location?.coordinates;
    if (Array.isArray(c) && c.length === 2 && (Number(c[0]) || Number(c[1]))) return { lat: Number(c[1]), lng: Number(c[0]) };
    return null;
  };
  const INDIA_CENTRE = { lat: 22.9734, lng: 78.6569 };
  const [mapCenter, setMapCenter] = useState(() => savedCoords() || INDIA_CENTRE);
  const [selectedCoords, setSelectedCoords] = useState(() => savedCoords());
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [isMapExpanded, setIsMapExpanded] = useState(false);

  const onMapClick = (e) => {
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    const loc = { lat, lng };
    setSelectedCoords(loc);
    setIsReverseGeocoding(true);
    
    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
      .then(res => res.json())
      .then(data => {
        setIsReverseGeocoding(false);
        if (data?.address) {
          const detectedCity = data.address.city || data.address.town || data.address.village || data.address.county || "Unknown City";
          handleCitySelect(detectedCity, loc);
          toast({ title: "Location Updated", description: `Selected ${detectedCity} from map.` });
        }
      })
      .catch(() => {
        setIsReverseGeocoding(false);
        toast({ title: "Detection Failed", description: "Could not identify the city.", variant: "destructive" });
      });
  };

  useEffect(() => {
    if (showLocationModal) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [showLocationModal]);

  // On opening: the saved point if there is one; otherwise the chosen city
  // (looked up by name), and the device's position if it is shared.
  useEffect(() => {
    if (!showLocationModal) return;
    const saved = savedCoords();
    if (saved) {
      setMapCenter(saved);
      setSelectedCoords(saved);
      return;
    }
    const name = city && city !== "Select Location" ? city.replace(" (Detected)", "").replace(" (Map)", "") : "";
    if (name && isLoaded && window.google?.maps?.Geocoder) {
      new window.google.maps.Geocoder().geocode({ address: `${name}, India` }, (results, status) => {
        if (status === "OK" && results?.[0]) {
          const p = results[0].geometry.location;
          setMapCenter({ lat: p.lat(), lng: p.lng() });
        }
      });
    }
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setMapCenter(loc);
          setSelectedCoords(loc);
        },
        () => {}, // not shared: the city (or all of India) stays in view
        { timeout: 8000 }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showLocationModal, isLoaded]);

  useEffect(() => {
    fetchZones();
  }, []);

  const fetchZones = async () => {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/public/zones`);
      const data = await res.json();
      if (data && data.length > 0) {
        setDynamicCities(data.map(z => z.name));
      }
    } catch (err) {
      console.log("Error fetching zones", err);
    }
  };

  // Sync city when user logs in or out
  useEffect(() => {
    if (user) {
      const skipped = sessionStorage.getItem("location_gate_skipped") === "true";
      if (user.city && !skipped) {
        setCity(user.city);
        sessionStorage.setItem("rozsewa_user_city", user.city);
      }
    } else {
      // Re-read from sessionStorage when user logs out
      setCity(sessionStorage.getItem("rozsewa_user_city") || "Select Location");
    }
  }, [user]);

  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    const fetchUnread = async () => {
      try {
        const { data } = await API.get('/notifications/unread-count');
        if (data && data.unreadCount !== undefined) {
          setUnreadCount(data.unreadCount);
        }
      } catch (err) {
        console.error("Failed to fetch unread count");
      }
    };
    fetchUnread();

    const handleNewNotif = () => setUnreadCount(prev => prev + 1);

    window.addEventListener('NEW_NOTIFICATION', handleNewNotif);
    window.addEventListener('focus', fetchUnread);
    // Mark-all-read/clear-all happen without a pathname change or a window
    // blur/focus cycle, so neither of the listeners above would otherwise
    // catch them while the user stays on the Notifications page.
    window.addEventListener('NOTIFICATIONS_UPDATED', fetchUnread);

    return () => {
      window.removeEventListener('NEW_NOTIFICATION', handleNewNotif);
      window.removeEventListener('focus', fetchUnread);
      window.removeEventListener('NOTIFICATIONS_UPDATED', fetchUnread);
    };
  }, [user, location.pathname]);

  // Home (mobile) gets an Urban-Company-style header that sits over the
  // banner: location on the left, wallet + profile on the right.
  const isHome = location.pathname === "/home";
  const [walletBalance, setWalletBalance] = useState(null);
  useEffect(() => {
    if (!isHome || !user || user.role !== "customer") { setWalletBalance(null); return; }
    let alive = true;
    API.get("/wallet")
      .then(({ data }) => { if (alive) setWalletBalance(Math.max(0, Number(data?.balance) || 0)); })
      .catch(() => { if (alive) setWalletBalance(null); });
    return () => { alive = false; };
  }, [isHome, user]);
  const cityLabel = city ? city.replace(" (Detected)", "").replace(" (Map)", "") : "Select Location";
  const addressLine = user?.addresses?.[0]?.address || user?.address || "Tap to change location";

  const handleCitySelect = async (selectedCity, coordinates = null) => {
    setCity(selectedCity);
    sessionStorage.setItem("rozsewa_user_city", selectedCity);
    if (coordinates) {
      sessionStorage.setItem("rozsewa_user_location", JSON.stringify(coordinates));
    } else {
      sessionStorage.removeItem("rozsewa_user_location");
    }

    if (user) {
      try {
        const updateData = { city: selectedCity };
        if (coordinates) {
          updateData.location = { type: 'Point', coordinates: [coordinates.lng, coordinates.lat] };
        }
        await API.put("/auth/profile", updateData);
      } catch (err) {
        console.error("Failed to update user profile city/location on backend:", err);
      }
    }

    setShowLocationModal(false);
    window.location.reload(); 
  };

  const handleUseCurrentLocation = async () => {
    toast({ title: "Accessing Location", description: "Fetching your current location..." });
    try {
      const loc = await detectLocation();
      if (loc) {
        let detectedCity = "Unknown City";
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${loc.lat}&lon=${loc.lng}`);
          const data = await res.json();
          detectedCity = data.address?.city || data.address?.town || data.address?.village || "Unknown City";
        } catch (e) {
          console.error("Reverse geocoding error:", e);
        }
        handleCitySelect(detectedCity, loc);
        toast({ title: "Location Updated", description: `Successfully detected ${detectedCity}.` });
      }
    } catch (err) {
      toast({ title: "Access Denied", description: "Please enable location services.", variant: "destructive" });
    }
  };

  const isActive = (path) => location.pathname === path;

  const handleProfileClick = (e) => {
    e.preventDefault();
    if (user) navigate("/profile");
    else navigate("/login");
  };

  return (
    <>
      <motion.header 
        initial={{ y: -20, opacity: 0 }} 
        animate={{ y: 0, opacity: 1 }} 
        className={isHome
          ? "absolute md:sticky top-0 inset-x-0 z-50 bg-transparent md:bg-white/80 md:dark:bg-[#0B1120]/80 md:backdrop-blur-xl md:border-b md:border-slate-200 md:dark:border-slate-800 md:shadow-sm"
          : "sticky top-0 z-50 bg-white/80 dark:bg-[#0B1120]/80 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 shadow-sm"}
      >
        {/* Desktop Navbar */}
        <div className="hidden md:block">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex h-[72px] items-center gap-6">
              <Link to="/" onClick={(e) => {
                if (location.pathname === "/") {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }} className="flex items-center shrink-0 mr-2">
                <img src="/RozSewa.png" alt="RojSewa" className="h-8 w-auto object-contain" />
              </Link>

              <button 
                onClick={() => setShowLocationModal(true)}
                className="flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-2 text-[14px] font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 transition-all shadow-sm group"
              >
                <MapPin className="h-4 w-4 text-blue-600 group-hover:scale-110 transition-transform" />
                <span className="truncate max-w-[140px]">
                  {city ? city.replace(" (Detected)", "").replace(" (Map)", "") : "Select Location"}
                </span>
                <ChevronDown className="h-4 w-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
              </button>

              <nav className="flex items-center gap-2 ml-4">
                {navLinks.map((link) => (
                  <Link key={link.path} to={link.path}
                    className={`relative px-4 py-2.5 text-[14px] font-black rounded-full transition-all ${
                      isActive(link.path) 
                      ? "text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10" 
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}>
                    {link.label}
                  </Link>
                ))}
              </nav>

              <div className="flex-1" />

              <div className="flex items-center gap-3">
                <Link to="/notifications" className="relative flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm">
                  <Bell className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#0B1120]">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>

                <LanguageSwitcher className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm text-slate-700 dark:text-slate-300" />

                <motion.button 
                  whileTap={{ scale: 0.9 }} 
                  onClick={toggleTheme} 
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm"
                >
                  {isDark ? <Sun className="h-5 w-5 text-amber-500" /> : <Moon className="h-5 w-5 text-slate-700" />}
                </motion.button>

                <div className="h-8 w-px bg-slate-200 dark:bg-slate-800 mx-1" />

                <button 
                  onClick={handleProfileClick} 
                  className="flex items-center gap-3 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 pl-1.5 pr-5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-500/20">
                    <User className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 leading-none">Account</span>
                    <span className="text-[14px] font-bold text-slate-900 dark:text-white leading-none mt-1">{user ? (user.name || user.ownerName || "User").split(" ")[0] : "Login"}</span>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Home header (UC-style, over the banner) — phones */}
        {isHome && (
          <div className="md:hidden px-4 pt-3 pb-2 flex items-start justify-between gap-3 text-white">
            <button
              onClick={() => setShowLocationModal(true)}
              className="min-w-0 text-left"
            >
              <span className="block text-[22px] font-bold leading-tight tracking-tight drop-shadow-md truncate">
                {cityLabel}
              </span>
              <span className="mt-0.5 flex items-center gap-1 text-[13px] font-medium text-white/90 drop-shadow-md">
                <span className="truncate max-w-[200px]">{addressLine}</span>
                <ChevronDown className="h-4 w-4 shrink-0" />
              </span>
            </button>

            <div className="flex shrink-0 items-start gap-2">
              <Link to="/notifications" aria-label="Notifications" className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md">
                <Bell className="h-[18px] w-[18px] text-slate-800" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-0.5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
              {walletBalance !== null && (
                <Link to="/wallet" aria-label="Wallet" className="flex flex-col items-center">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md">
                    <WalletIcon className="h-[18px] w-[18px] text-violet-600" />
                  </span>
                  <span className="-mt-1.5 rounded-full bg-white px-1.5 py-px text-[9.5px] leading-tight font-bold text-slate-900 shadow">
                    ₹{walletBalance.toLocaleString("en-IN")}
                  </span>
                </Link>
              )}
              <button
                onClick={handleProfileClick}
                aria-label="Profile"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md"
              >
                <User className="h-[18px] w-[18px] text-slate-800" />
              </button>
            </div>
          </div>
        )}

        {/* Mobile Navbar */}
        <div className={`md:hidden ${location.pathname === '/' || isHome ? 'hidden' : ''}`}>
          <div className="px-3 sm:px-4 flex h-[68px] items-center justify-between">
            <Link to="/" onClick={(e) => {
              if (location.pathname === "/") {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }} className="flex items-center shrink-0">
              <img src="/RozSewa.png" alt="RojSewa" className="h-8 w-auto object-contain" />
            </Link>

            <button
              onClick={() => setShowLocationModal(true)}
              className="flex items-center justify-center gap-1 sm:gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-2 sm:px-3.5 py-2 text-[13px] font-bold text-slate-900 dark:text-white transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 shadow-sm min-w-0 -ml-3 mr-1"
            >
              <MapPin className="h-4 w-4 shrink-0 text-blue-600" />
              <span className="max-w-[90px] truncate">
                {city ? city.replace(" (Detected)", "").replace(" (Map)", "") : "Select Location"}
              </span>
              <ChevronDown className="h-3 w-3 shrink-0 text-slate-400 max-[380px]:hidden" />
            </button>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <Link
                to="/notifications"
                className="relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
              >
                <Bell className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#0B1120]">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
              <LanguageSwitcher className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm text-slate-700 dark:text-slate-300" />
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={toggleTheme}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
              >
                {isDark ? <Sun className="h-5 w-5 text-amber-500" /> : <Moon className="h-5 w-5 text-slate-700" />}
              </motion.button>
              <button
                onClick={handleProfileClick}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-blue-100 dark:border-blue-900/50 bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 transition-colors hover:bg-blue-100 dark:hover:bg-blue-500/30 shadow-sm"
              >
                <User className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </motion.header>

      {/* Location Selector Sheet */}
      <AnimatePresence>
        {showLocationModal && (() => {
          const current = city && city !== "Select Location" ? city.replace(" (Detected)", "").replace(" (Map)", "") : "";
          const isCurrent = (c) => !!current && (current === c || current.includes(c));
          // The city in use goes first, even when it isn't one of the listed ones.
          const options = current && !dynamicCities.some(isCurrent) ? [current, ...dynamicCities] : [
            ...dynamicCities.filter(isCurrent),
            ...dynamicCities.filter((c) => !isCurrent(c)),
          ];
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLocationModal(false)}
              className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
            >
              <motion.div
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-label="Select location"
                className="flex max-h-[90vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl"
              >
                <div className="flex items-center justify-between px-5 pb-3 pt-5">
                  <div>
                    <h3 className="text-[20px] font-semibold text-slate-900 dark:text-white">Select location</h3>
                    <p className="text-[12.5px] text-slate-500 dark:text-slate-400">See services and experts near you</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLocationModal(false)}
                    aria-label="Close"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-6">
                  {/* Search a city */}
                  <form onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.target;
                    const input = form.elements.manualCity.value.trim();
                    if (input) {
                      const submitBtn = form.querySelector('button[type="submit"]');
                      const originalText = submitBtn.innerText;
                      submitBtn.innerText = "Finding…";
                      submitBtn.disabled = true;
                      try {
                        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(input)}&limit=1`);
                        const data = await res.json();
                        if (data && data.length > 0) {
                          let detectedCity = input;
                          if (data[0].name) {
                            detectedCity = data[0].name;
                          } else if (data[0].display_name) {
                            detectedCity = data[0].display_name.split(',')[0];
                          }
                          const loc = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
                          handleCitySelect(detectedCity, loc);
                        } else {
                          toast({ title: "Invalid Location", description: "We couldn't find that location. Please try a valid city.", variant: "destructive" });
                        }
                      } catch (err) {
                        toast({ title: "Verification Failed", description: "Could not verify the location. Try again.", variant: "destructive" });
                      } finally {
                        submitBtn.innerText = originalText;
                        submitBtn.disabled = false;
                      }
                    }
                  }}>
                    <div className="relative">
                      <Search className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        name="manualCity"
                        placeholder="Search for your city"
                        aria-label="City name"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-20 text-[14px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-blue-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-blue-700"
                      >
                        Set
                      </button>
                    </div>
                  </form>

                  {/* Device location */}
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    className="flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                      <LocateFixed className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14.5px] font-semibold text-blue-600 dark:text-blue-400">Use my current location</span>
                      <span className="block text-[12px] text-slate-500 dark:text-slate-400">Using your phone's GPS</span>
                    </span>
                  </button>

                  {/* Map */}
                  {isLoaded && (
                    <div className={`relative overflow-hidden rounded-2xl border border-slate-200 transition-all duration-300 dark:border-slate-800 ${isMapExpanded ? "h-[340px]" : "h-[170px]"}`}>
                      <GoogleMap
                        mapContainerStyle={{ width: "100%", height: "100%" }}
                        center={selectedCoords || mapCenter}
                        zoom={selectedCoords ? 13 : current ? 11 : 4}
                        onClick={onMapClick}
                        options={{ disableDefaultUI: true, zoomControl: true }}
                      >
                        {selectedCoords && <MarkerF position={selectedCoords} />}
                      </GoogleMap>
                      <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-white/95 px-3 py-1 text-[11.5px] font-medium text-slate-700 shadow-sm dark:bg-slate-900/95 dark:text-slate-200">
                        {isReverseGeocoding ? "Finding the city…" : "Tap the map to set your location"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => { e.preventDefault(); setIsMapExpanded(!isMapExpanded); }}
                        aria-label={isMapExpanded ? "Make map smaller" : "Make map bigger"}
                        className="absolute right-2 top-2 rounded-full bg-white/95 p-2 text-slate-700 shadow-sm hover:text-blue-600 dark:bg-slate-900/95 dark:text-slate-200"
                      >
                        {isMapExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                      </button>
                    </div>
                  )}

                  {current && (
                    <p className="flex items-center gap-1.5 text-[13px] text-slate-600 dark:text-slate-300">
                      <MapPin className="h-4 w-4 text-blue-600" /> Showing services in <span className="font-semibold text-slate-900 dark:text-white">{current}</span>
                    </p>
                  )}

                  {/* Cities */}
                  <div>
                    <h4 className="mb-2 text-[13px] font-semibold text-slate-900 dark:text-white">Popular cities</h4>
                    <div className="grid grid-cols-2 gap-2">
                      {options.map((c) => {
                        const on = isCurrent(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleCitySelect(c)}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-[14px] font-medium transition-colors ${on
                              ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"
                              : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"}`}
                          >
                            <span className="truncate">{c}</span>
                            {on && <Check className="h-4 w-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </>
  );
};

export default TopNav;
