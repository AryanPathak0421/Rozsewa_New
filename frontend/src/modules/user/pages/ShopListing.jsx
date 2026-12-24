import { useScrollLock } from "@/lib/scrollLock";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Star, MapPin, BadgeCheck, ArrowLeft, Filter, SortAsc, X, CheckCircle2, ChevronRight, Check } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import SearchBar from "@/modules/user/components/SearchBar";
import ServiceCard from "@/modules/user/components/ServiceCard";
import API from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import CategoryGrid from "@/modules/user/components/CategoryGrid";

const ShopListing = () => {
  const navigate = useNavigate();
  const { userLocation, userCity } = useAuth();
  const [searchParams] = useSearchParams();
  const category = searchParams.get("category") || "";
  const serviceId = searchParams.get("serviceId") || "";
  const serviceName = searchParams.get("serviceName") || "";
  const categoryId = searchParams.get("categoryId") || "";
  const isEmergency = searchParams.get("emergency") === "true";
  const filterParam = searchParams.get("filter");
  const initialSort = filterParam === 'nearby' ? 'distance' : 'rating';

  // Filters State
  const [sortBy, setSortBy] = useState(initialSort);
  const [minRating, setMinRating] = useState("");
  const [homeVisit, setHomeVisit] = useState(false);
  const [storeVisitOnly, setStoreVisitOnly] = useState(false);
  const [is24x7, setIs24x7] = useState(false);
  const [hasCombo, setHasCombo] = useState(false);
  const [radius, setRadius] = useState(15);

  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const mode = searchParams.get("mode") || "partner";
  const filterOpenParam = searchParams.get("filterOpen") === "true";

  const [isFilterOpen, setIsFilterOpen] = useState(filterOpenParam);
  useScrollLock(!!isFilterOpen);
  const [activeFilterTab, setActiveFilterTab] = useState("sort");



  useEffect(() => {
    if (filterOpenParam) {
      setIsFilterOpen(true);
      // Clean up the URL so it doesn't re-trigger on reload
      searchParams.delete("filterOpen");
      navigate(`?${searchParams.toString()}`, { replace: true });
    }
  }, [filterOpenParam, navigate, searchParams]);

  useEffect(() => {
    if (mode !== "sewak") {
      fetchProviders();
    } else {
      setLoading(false);
    }
  }, [category, serviceId, serviceName, isEmergency, searchQuery, mode, minRating, homeVisit, storeVisitOnly, is24x7, hasCombo, radius, userCity]);

  const fetchProviders = async () => {
    setLoading(true);
    try {
      const params = { 
        category, 
        serviceId,
        serviceName,
        search: searchQuery, 
        emergency: isEmergency, 
        mode,
        minRating,
        homeVisit: homeVisit ? "true" : "",
        storeVisitOnly: storeVisitOnly ? "true" : "",
        is24x7: is24x7 ? "true" : "",
        hasCombo: hasCombo ? "true" : "",
        radius
      };
      if (userLocation) {
        params.lat = userLocation.lat;
        params.lng = userLocation.lng;
      }
      if (userCity) {
        params.city = userCity;
      }
      let { data } = await API.get(`/public/providers`, { params });
      setProviders(data);
    } catch (error) {
      console.error("Error fetching providers:", error);
    } finally {
      setLoading(false);
    }
  };

  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return null;
    const R = 6371; 
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return (R * c).toFixed(1);
  };

  const allProvidersList = providers.map(p => {
    let distanceStr = "N/A";
    let numericDistance = 999;
    if (userLocation && p.location && p.location.coordinates && p.location.coordinates.length === 2) {
      const dist = calculateDistance(userLocation.lat, userLocation.lng, p.location.coordinates[1], p.location.coordinates[0]);
      if (dist) {
        distanceStr = `${dist} km`;
        numericDistance = parseFloat(dist);
      }
    }

    return {
      id: p._id,
      name: p.shopName || p.name,
      category: p.vendorType?.name || category,
      rating: p.rating !== undefined ? p.rating : 4.5,
      reviews: p.reviewCount || 0,
      distance: distanceStr,
      numericDistance,
      // Listed for one service: that partner's price for it, not "from".
      price: p.matchedService?.price ?? (p.startingPrice || 199),
      priceLabel: p.matchedService ? "" : "From",
      // Listed for one service: the partner's photo of that service first.
      image: p.matchedService?.image || p.profileImage || `https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=400&h=300&fit=crop`,
      verified: p.status === "verified",
      emergency: !!(p.isEmergencyEnabled || p.is24x7)
    };
  });

  // The backend search (fetchProviders' `search` param) already matches shop
  // name, owner name, service names, and category/subcategory names — a
  // provider whose match came from a service or subcategory, not their own
  // shop name, was silently dropped right back out by re-filtering here on
  // name/category text alone.
  const sorted = [...allProvidersList].sort((a, b) => {
    if (sortBy === "rating") return b.rating - a.rating;
    if (sortBy === "price_low") return a.price - b.price;
    if (sortBy === "price_high") return b.price - a.price;
    return a.numericDistance - b.numericDistance;
  });

  const activeFiltersCount = (minRating ? 1 : 0) + (homeVisit ? 1 : 0) + (storeVisitOnly ? 1 : 0) + (is24x7 ? 1 : 0) + (hasCombo ? 1 : 0) + (radius !== 15 ? 1 : 0);

  // Filters sheet: groups on the left, a count on each group that has something chosen.
  const FILTER_TABS = [
    { id: "sort", label: "Sort" },
    { id: "services", label: "Services" },
    { id: "offers", label: "Offers" },
    { id: "rating", label: "Rating" },
    { id: "area", label: "Area" },
  ];
  const tabCount = {
    sort: 0,
    services: (homeVisit ? 1 : 0) + (storeVisitOnly ? 1 : 0) + (is24x7 ? 1 : 0),
    offers: hasCombo ? 1 : 0,
    rating: minRating ? 1 : 0,
    area: radius !== 15 ? 1 : 0,
  };
  const sectionLabel = "mb-1 text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";
  const optionRow = (on) => `flex cursor-pointer items-center gap-3 border-b border-slate-100 py-3 last:border-0 dark:border-slate-800 ${on ? "" : "opacity-90"}`;
  const radioDot = (on) => `flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${on ? "border-blue-600 bg-blue-600" : "border-slate-300 dark:border-slate-600"}`;
  const checkBox = (on) => `flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${on ? "border-blue-600 bg-blue-600" : "border-slate-300 dark:border-slate-600"}`;

  const clearFilters = () => {
    setSortBy('distance');
    setMinRating("");
    setHomeVisit(false);
    setStoreVisitOnly(false);
    setIs24x7(false);
    setHasCombo(false);
    setRadius(15);
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-20 md:pb-0">
      <div className="hidden md:block"><TopNav /></div>
      
      {/* Header */}
      {/* z-30, not z-10: <main> below is position:static, so its own
          positioned descendants (a ServiceCard's z-10 favorite heart, its
          z-20 price pill) compared directly at this level, tied at z-10 and
          won on DOM order since <main> comes later — poking through the
          search suggestion dropdown nested in here despite its own z-60. */}
      <div className="relative pt-6 pb-4 px-5 sm:px-8 bg-gradient-to-b from-[#e0f2fe] via-[#f0f9ff] to-slate-50 dark:from-slate-900 dark:via-slate-900/50 dark:to-slate-950 rounded-b-[2rem] shadow-sm mb-2 z-30">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <motion.button whileTap={{ scale: 0.9 }} onClick={() => navigate('/')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
                <ArrowLeft className="h-5 w-5" />
              </motion.button>
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white line-clamp-1">
                  {mode === "sewak" ? "Select a Service Category" : (isEmergency ? "🚨 Emergency Providers" : (searchQuery ? `Search: "${searchQuery}"` : (serviceName || category || "All Services")))}
                </h1>
                {mode !== "sewak" && (
                  <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                    {serviceName && !searchQuery && !isEmergency
                      ? `${category ? `${category.trim()} · ` : ""}${sorted.length} ${sorted.length === 1 ? "partner offers" : "partners offer"} this service`
                      : `${sorted.length} providers found`}
                  </p>
                )}
              </div>
            </div>
            
            {/* Filter Toggle Button */}
            {mode !== "sewak" && (
              <motion.button 
                whileTap={{ scale: 0.95 }}
                onClick={() => setIsFilterOpen(true)}
                className="relative flex h-10 items-center gap-2 rounded-full bg-white dark:bg-slate-900 px-4 shadow-sm border border-slate-200 dark:border-slate-800"
              >
                <Filter className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300 hidden sm:inline">Filters</span>
                {activeFiltersCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-sm ring-2 ring-white dark:ring-slate-900">
                    {activeFiltersCount}
                  </span>
                )}
              </motion.button>
            )}
          </div>
          
          <SearchBar mode={mode} initialValue={searchQuery} onSearch={(val) => {
            setSearchQuery(val);
          }} onFilterClick={() => setIsFilterOpen(true)} hideFilterIcon={true} />
          
          {/* Active Filter Chips */}
          {activeFiltersCount > 0 && mode !== "sewak" && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide pt-1">
              {minRating && (
                <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:border-blue-900 dark:bg-blue-900/30 dark:text-blue-400">
                  <span>{minRating}+ Stars</span>
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setMinRating("")} />
                </div>
              )}
              {homeVisit && (
                <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:border-blue-900 dark:bg-blue-900/30 dark:text-blue-400">
                  <span>Home Visit</span>
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setHomeVisit(false)} />
                </div>
              )}
              {storeVisitOnly && (
                <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:border-blue-900 dark:bg-blue-900/30 dark:text-blue-400">
                  <span>Store Visit Only</span>
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setStoreVisitOnly(false)} />
                </div>
              )}
              {is24x7 && (
                <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:border-blue-900 dark:bg-blue-900/30 dark:text-blue-400">
                  <span>24/7 Service</span>
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setIs24x7(false)} />
                </div>
              )}
              {hasCombo && (
                <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 dark:border-blue-900 dark:bg-blue-900/30 dark:text-blue-400">
                  <span>Offers</span>
                  <X className="h-3 w-3 cursor-pointer" onClick={() => setHasCombo(false)} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <main className="container max-w-6xl px-5 sm:px-8 space-y-6 pt-2">
        {mode === "sewak" ? (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Sewak Categories</h2>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-[24px] border border-slate-200 dark:border-slate-800 shadow-sm">
              <CategoryGrid showAll={true} mode={mode} searchQuery={searchQuery} />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {sorted.map((p) => (
              <ServiceCard key={p.id} {...p} />
            ))}
            {sorted.length === 0 && !loading && (
              <div className="col-span-full py-16 flex flex-col items-center justify-center">
                <div className="h-16 w-16 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center mb-4">
                  <Filter className="h-8 w-8 text-slate-400" />
                </div>
                {serviceName && activeFiltersCount === 0 ? (
                  <>
                    <p className="text-slate-700 dark:text-slate-200 font-semibold text-center">No partner offers {serviceName} near you yet.</p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 text-center">Post your requirement and nearby experts will get back to you.</p>
                    <button
                      onClick={() => navigate(categoryId ? `/submit-lead?category=${encodeURIComponent(categoryId)}` : "/submit-lead")}
                      className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
                    >
                      Post your requirement
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-slate-500 dark:text-slate-400 font-medium">No providers match your exact filters.</p>
                    <button onClick={clearFilters} className="mt-4 text-blue-600 font-bold hover:underline">Clear all filters</button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </main>
      
      <BottomNav mode={mode} />

      {/* Modern Filter Bottom Sheet */}
      <AnimatePresence>
        {isFilterOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsFilterOpen(false)}
              className="fixed inset-0 z-50 bg-slate-900/50"
            />
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              role="dialog" aria-label="Filters"
              className="fixed bottom-0 left-0 right-0 z-50 mx-auto flex h-[78vh] max-h-[620px] max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900"
            >
              <div className="flex items-center justify-between px-5 pb-3 pt-5">
                <div>
                  <h2 className="text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">Filters</h2>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{activeFiltersCount > 0 ? `${activeFiltersCount} applied` : "Refine providers near you"}</p>
                </div>
                <button type="button" onClick={() => setIsFilterOpen(false)} aria-label="Close filters"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex min-h-0 flex-1 border-t border-slate-100 dark:border-slate-800">
                {/* Left: filter groups */}
                <div className="w-[118px] shrink-0 overflow-y-auto bg-slate-50 py-1 dark:bg-slate-950">
                  {FILTER_TABS.map(t => {
                    const on = activeFilterTab === t.id;
                    const count = tabCount[t.id];
                    return (
                      <button key={t.id} type="button" onClick={() => setActiveFilterTab(t.id)}
                        className={`relative flex w-full items-center justify-between gap-1 px-4 py-3.5 text-left text-[14px] transition-colors ${on
                          ? "bg-white font-semibold text-slate-900 dark:bg-slate-900 dark:text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}>
                        {on && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-blue-600" />}
                        {t.label}
                        {count > 0 && <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10.5px] font-semibold text-white">{count}</span>}
                      </button>
                    );
                  })}
                </div>

                {/* Right: options */}
                <div className="min-w-0 flex-1 overflow-y-auto px-4 py-3">
                  {activeFilterTab === "sort" && (
                    <div>
                      <p className={sectionLabel}>Sort by</p>
                      {[
                        { v: "distance", label: "Distance", hint: "Nearest first" },
                        { v: "rating", label: "Rating", hint: "Highest rated first" },
                        { v: "price_low", label: "Price", hint: "Low to high" },
                        { v: "price_high", label: "Price", hint: "High to low" },
                      ].map(o => (
                        <label key={o.v} className={optionRow(sortBy === o.v)}>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14.5px] text-slate-900 dark:text-white">{o.label}</span>
                            <span className="block text-[12px] text-slate-500 dark:text-slate-400">{o.hint}</span>
                          </span>
                          <span className={radioDot(sortBy === o.v)}>{sortBy === o.v && <span className="h-2 w-2 rounded-full bg-white" />}</span>
                          <input type="radio" name="sort" checked={sortBy === o.v} onChange={() => setSortBy(o.v)} className="sr-only" />
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterTab === "services" && (
                    <div>
                      <p className={sectionLabel}>Where the service happens</p>
                      <label className={optionRow(homeVisit)}>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] text-slate-900 dark:text-white">Home Visit</span>
                          <span className="block text-[12px] text-slate-500 dark:text-slate-400">Partner comes to you</span>
                        </span>
                        <span className={checkBox(homeVisit)}>{homeVisit && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}</span>
                        <input type="checkbox" checked={homeVisit} onChange={() => { setHomeVisit(!homeVisit); if (!homeVisit) setStoreVisitOnly(false); }} className="sr-only" />
                      </label>
                      <label className={optionRow(storeVisitOnly)}>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] text-slate-900 dark:text-white">Store Visit Only</span>
                          <span className="block text-[12px] text-slate-500 dark:text-slate-400">You visit the shop</span>
                        </span>
                        <span className={checkBox(storeVisitOnly)}>{storeVisitOnly && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}</span>
                        <input type="checkbox" checked={storeVisitOnly} onChange={() => { setStoreVisitOnly(!storeVisitOnly); if (!storeVisitOnly) setHomeVisit(false); }} className="sr-only" />
                      </label>
                      <p className={`${sectionLabel} mt-4`}>Availability</p>
                      <label className={optionRow(is24x7)}>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] text-slate-900 dark:text-white">24/7 Services</span>
                          <span className="block text-[12px] text-slate-500 dark:text-slate-400">Open day and night</span>
                        </span>
                        <span className={checkBox(is24x7)}>{is24x7 && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}</span>
                        <input type="checkbox" checked={is24x7} onChange={() => setIs24x7(!is24x7)} className="sr-only" />
                      </label>
                    </div>
                  )}

                  {activeFilterTab === "offers" && (
                    <div>
                      <p className={sectionLabel}>Offers</p>
                      <label className={optionRow(hasCombo)}>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] text-slate-900 dark:text-white">Special Offer / Combo</span>
                          <span className="block text-[12px] text-slate-500 dark:text-slate-400">Partners with combo deals</span>
                        </span>
                        <span className={checkBox(hasCombo)}>{hasCombo && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}</span>
                        <input type="checkbox" checked={hasCombo} onChange={() => setHasCombo(!hasCombo)} className="sr-only" />
                      </label>
                    </div>
                  )}

                  {activeFilterTab === "rating" && (
                    <div>
                      <p className={sectionLabel}>Customer rating</p>
                      <div className="grid grid-cols-2 gap-2">
                        {["4.5", "4.0", "3.5", "3.0"].map((r) => (
                          <label key={r} className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-3 text-[14px] transition-colors ${minRating === r
                            ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                            : "border-slate-200 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"}`}>
                            <Star className={`h-4 w-4 ${minRating === r ? "fill-current" : "fill-amber-400 text-amber-400"}`} />
                            <span className="font-medium">{r}+</span>
                            <input type="radio" name="rating" checked={minRating === r} onChange={() => setMinRating(r)} className="sr-only" />
                          </label>
                        ))}
                      </div>
                      {minRating && (
                        <button type="button" onClick={() => setMinRating("")} className="mt-3 text-[13px] font-medium text-blue-600 dark:text-blue-400">Any rating</button>
                      )}
                    </div>
                  )}

                  {activeFilterTab === "area" && (
                    <div>
                      <p className={sectionLabel}>Search radius</p>
                      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[13px] text-slate-500 dark:text-slate-400">Within</span>
                          <span className="text-[22px] font-semibold text-slate-900 dark:text-white">{radius} <span className="text-[14px] font-medium text-slate-500">km</span></span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="50"
                          step="1"
                          value={radius}
                          onChange={(e) => setRadius(parseInt(e.target.value))}
                          className="mt-3 w-full accent-blue-600"
                        />
                        <div className="mt-1 flex justify-between text-[12px] text-slate-400">
                          <span>1 km</span>
                          <span>50 km</span>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {[5, 10, 15, 25, 50].map(km => (
                          <button key={km} type="button" onClick={() => setRadius(km)}
                            className={`rounded-full border px-3 py-1 text-[13px] transition-colors ${radius === km
                              ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                              : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
                            {km} km
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex gap-2.5 border-t border-slate-100 p-4 dark:border-slate-800">
                <button type="button" onClick={clearFilters}
                  className="h-12 flex-1 rounded-xl border border-slate-300 text-[14.5px] font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800">
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => setIsFilterOpen(false)}
                  className="h-12 flex-[1.6] rounded-xl bg-blue-600 text-[14.5px] font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ShopListing;
