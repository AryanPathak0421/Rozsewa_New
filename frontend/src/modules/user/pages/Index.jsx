import { useScrollLock } from "@/lib/scrollLock";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, ArrowRight, Loader2, Image as ImageIcon, Briefcase, Heart, ShoppingBag, Recycle, MessageCircle, Gift, HandHeart } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import TopNav from "@/modules/user/components/TopNav";
import BottomNav from "@/modules/user/components/BottomNav";
import EmergencyButton from "@/modules/user/components/EmergencyButton";
import SearchBar from "@/modules/user/components/SearchBar";
import CategoryGrid from "@/modules/user/components/CategoryGrid";
import PromoBannerCarousel from "@/modules/user/components/PromoBannerCarousel";
import HomeServiceRows from "@/modules/user/components/HomeServiceRows";
import QuickTilesSlider from "@/modules/user/components/QuickTilesSlider";
import FeedbackCard from "@/modules/user/components/FeedbackCard";
import SpotlightRow from "@/modules/user/components/SpotlightRow";
import StickyHomeSearch from "@/modules/user/components/StickyHomeSearch";
import OfferCard from "@/components/OfferCard";
import ServiceCard from "@/modules/user/components/ServiceCard";
import RecentBookingTracker from "@/modules/user/components/RecentBookingTracker";
import { useAuth } from "@/context/AuthContext";
import API from "@/lib/api";
import { pickTopBanners, readHomeBanners, saveHomeBanners } from "@/lib/homeBanners";
import { mediaUrl, reportBannerSeen, rememberBannerClick } from "@/lib/bannerTracking";
import { UserCircle, ShieldCheck, Tag, Clock, Siren, Truck, Zap } from "lucide-react";

// Last-resort fallback if even the admin hasn't created a promotional banner
// yet — never shown once at least one exists, nor while banners are loading.
const defaultBanners = [
  { id: 1, title: "RozSewa Bazaar", subtitle: "Buy & sell used items near you", image: "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=1200&q=80", link: "/bazaar" },
  { id: 2, title: "Got something to sell?", subtitle: "Post your ad on Bazaar today", image: "https://images.unsplash.com/photo-1607083206968-13611e3d76db?w=1200&q=80", link: "/scrap/add" },
];

const Index = () => {
  const navigate = useNavigate();
  const { userLocation, userCity, userState, userDistrict, userPincode, detectLocation, serviceMode, setServiceMode, user } = useAuth();
  useScrollLock(!serviceMode); // the mode chooser is open
  // Two carousels, each with its own source:
  //  - TOP: admin promotional banners (Banner model, managed at /admin/banners).
  //  - LOWER (above Bazaar Chats): paid partner banners (ProviderBanner model,
  //    managed at /admin/provider-banners).
  // Neither ever displaces the other.
  const [partnerBanners, setPartnerBanners] = useState([]);
  const [adminBanners, setAdminBanners] = useState(readHomeBanners);
  const [bannersLoaded, setBannersLoaded] = useState(false);
  // Live offer cards for the home carousel. Failing to load them must never
  // block the rest of the home page, so this is fetched on its own.
  const [homeOffers, setHomeOffers] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [bazaarChats, setBazaarChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [direction, setDirection] = useState(0);
  // Insta Work can be switched off, and is off in places it has not launched
  // in yet. Sending someone to a screen that only says "not available" is
  // worse than not offering it, so the card waits to hear that it is on.
  const [instaEnabled, setInstaEnabled] = useState(false);

  useEffect(() => {
    const init = async () => {
      const savedCity = sessionStorage.getItem("rozsewa_user_city");
      const skipped = sessionStorage.getItem("location_gate_skipped") === "true";
      if (!userLocation && !savedCity && !skipped) {
        try {
          await detectLocation();
        } catch (err) {
          console.log("Location access denied or failed");
        }
      }
    };
    init();
  }, []);

  useEffect(() => {
    fetchHomeData();
  }, [userLocation, userCity, userState, userDistrict, userPincode]);

  // Scroll Restoration Logic
  useEffect(() => {
    const handleScroll = () => {
      sessionStorage.setItem('homeScrollPosition', window.scrollY);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!loading) {
      const savedPos = sessionStorage.getItem('homeScrollPosition');
      if (savedPos) {
        setTimeout(() => {
          window.scrollTo(0, parseInt(savedPos, 10));
        }, 50);
      }
    }
  }, [loading]);

  const fetchHomeData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (userLocation) {
        params.append("lat", userLocation.lat);
        params.append("lng", userLocation.lng);
        params.append("radius", 15);
      } 
      
      if (userCity) params.append("city", userCity);
      if (userState) params.append("state", userState);
      if (userDistrict) params.append("district", userDistrict);
      if (userPincode) params.append("pincode", userPincode);

      const providersEndpoint = `/public/featured-providers?${params.toString()}`;

      // Shown as soon as they arrive, not after the slowest request below. If
      // they cannot be fetched, the ones from last time stay.
      const showAdminBanners = ({ data }) => {
        const aBanners = (data || []).map((b, i) => ({
          id: b._id || b.id || i,
          title: b.title || "",
          subtitle: b.description || b.subtitle || "",
          ctaText: b.ctaText || "",
          link: b.ctaLink || b.link || "/shops",
          // A video-only banner has no image: no stock picture before it plays.
          image: mediaUrl(b.imageUrl || b.image) || (b.videoUrl ? undefined : defaultBanners[i % defaultBanners.length].image),
          video: b.videoUrl ? mediaUrl(b.videoUrl) : null
        }));
        setAdminBanners(aBanners);
        saveHomeBanners(aBanners);
      };

      // Each section loads on its own: a failing banner request must not
      // empty the featured providers (or the other way round).
      const [, providerBannersRes, providersRes] = await Promise.allSettled([
        API.get("/public/banners").then(showAdminBanners).finally(() => setBannersLoaded(true)),
        API.get(`/public/provider-banners/active?${params.toString()}`),
        API.get(providersEndpoint)
      ]);
      const ok = (r) => (r.status === "fulfilled" ? r.value : { data: null });

      // Paid partner banners, already ranked and capped by the server.
      const pBanners = (ok(providerBannersRes).data?.banners || [])
        .filter((b) => b.imageUrl)
        .map((b) => ({
          id: b._id,
          isProviderBanner: true,
          providerId: b.provider?._id || b.provider,
          title: "",
          subtitle: "",
          link: `/shop/${b.provider?._id || b.provider}`,
          image: mediaUrl(b.imageUrl)
        }));

      setPartnerBanners(pBanners);

      if (user) {
        try {
          const chatsRes = await API.get('/bazaar/user-offers');
          if (chatsRes.data.success) {
            setBazaarChats(chatsRes.data.data.slice(0, 3)); // Show top 3 recent chats
          }
        } catch (e) {
          console.error("Failed to fetch bazaar chats", e);
        }
      }

      let providersData = Array.isArray(ok(providersRes).data) ? ok(providersRes).data : [];

      const mappedProviders = providersData.map(p => ({
        id: p._id,
        name: p.shopName || p.name,
        category: p.vendorType?.name || "Service",
        rating: p.rating !== undefined ? p.rating : 4.5,
        reviews: p.reviews || 0,
        distance: "Nearby",
        price: p.startingPrice,
        image: p.profileImage || "https://images.unsplash.com/photo-1521791136064-7986c29596ba?w=800&q=80",
        verified: true,
        emergency: false
      }));
      setFeatured(mappedProviders.length > 0 ? mappedProviders : []);
    } catch (err) {
      console.error("Home fetch failed:", err);
      setFeatured([]);
    } finally {
      setLoading(false);
    }
  };

  // Whether to offer Insta Work here at all. Asked for the city, because it
  // launches city by city. Kept apart from the main home fetch so it runs when
  // the session is ready — folded into that fetch, it only ran if the user had
  // already loaded by the time a location change triggered it, which on a cold
  // load it had not.
  //
  // GET /insta/services is deliberately public ("so the Insta menu can
  // render before login" — instaRoutes.js) — a guard here that skipped the
  // fetch for a signed-out visitor hid the whole CTA from every guest,
  // contradicting that.
  useEffect(() => {
    let cancelled = false;
    API.get(`/insta/services${userCity ? `?city=${encodeURIComponent(userCity)}` : ""}`)
      .then(({ data }) => {
        if (!cancelled) {
          setInstaEnabled(data.enabled !== false && (data.services || []).length > 0);
        }
      })
      .catch(() => { if (!cancelled) setInstaEnabled(false); });
    return () => { cancelled = true; };
  }, [user, userCity]);

  // Admin media for the quick tiles; the home page is fine without it.
  const [tileMedia, setTileMedia] = useState({});
  useEffect(() => {
    let cancelled = false;
    API.get("/public/home-tiles")
      .then(({ data }) => { if (!cancelled) setTileMedia(data?.tiles || {}); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    API.get("/public/offers?limit=10")
      .then(({ data }) => { if (!cancelled) setHomeOffers(data.offers || []); })
      .catch(() => { /* home page renders fine without offers */ });
    return () => { cancelled = true; };
  }, []);

  const handleSearch = (query, filter) => {
    let url = `/shops?mode=${serviceMode}&`;
    if (query && query.trim()) url += `search=${encodeURIComponent(query)}&`;
    if (filter && filter !== 'all') url += `filter=${encodeURIComponent(filter)}&`;
    url = url.replace(/&$/, '');

    navigate(url);
  };

  const handleBannerClick = async (banner) => {
    if (banner.isProviderBanner) {
      rememberBannerClick(banner.id, banner.providerId);
      API.post(`/public/provider-banners/${banner.id}/click`).catch(() => {});
    }
    const link = banner.link;
    if (!link) return;
    // External links (admin-set full URLs) need a real browser navigation;
    // react-router's navigate() can't leave the SPA.
    if (/^https?:\/\//i.test(link)) {
      window.open(link, "_blank", "noopener,noreferrer");
    } else {
      navigate(link);
    }
  };

  // Bazaar / Insta Work / Refer & Earn / Sell Scrap used to each be their
  // own full-width card, stacked one after another — four scrolls' worth of
  // near-identical banners. Laid out as a 2x2 grid of compact tiles instead,
  // defined once here so both the Local Expert and Sewak branches stay
  // in sync. Insta Work drops out of the grid entirely when disabled for
  // this city, rather than leaving an empty slot.
  // Partner banners first (paid, location-matched); falls back to the
  // admin-managed promotional banners when none are active for this
  // location, and only to the hardcoded defaults if the admin hasn't made
  // one either — the slot is never just blank.
  // Views count only partner banners that were actually on screen.
  const handleBannerSeen = useCallback((banner) => {
    if (banner?.isProviderBanner) reportBannerSeen(banner.id);
  }, []);

  // Top carousel: admin banners only; the built-in two only if the admin has
  // none. While the first ones load the slot is a plain loading block.
  const topBanners = pickTopBanners(adminBanners, bannersLoaded, defaultBanners);

  // The four quick tiles. Insta Work drops out when it is off for this city.
  // A tile the admin gave an image, GIF or video (Admin → Home Tiles Media)
  // shows that media; the others keep their icon card.
  const quickTiles = [
    { key: "bazaar", to: "/bazaar", title: "RozSewa Bazaar", sub: "Buy & sell nearby", Icon: ShoppingBag, tone: "border-teal-100 dark:border-teal-800/50 bg-teal-50/70 dark:bg-teal-900/20", tint: "text-teal-600" },
    instaEnabled && { key: "insta", to: "/insta-work", title: "Insta Work", sub: "Book by the hour", Icon: Zap, tone: "border-amber-100 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-900/20", tint: "text-amber-500" },
    { key: "refer", to: "/refer-earn", title: "Refer & Earn", sub: "Earn RozSewa Coins", Icon: Gift, tone: "border-fuchsia-100 dark:border-fuchsia-800/50 bg-fuchsia-50/70 dark:bg-fuchsia-900/20", tint: "text-fuchsia-600" },
    { key: "scrap", to: "/scrap/add", title: "Sell Scrap", sub: "Get instant pickup", Icon: Recycle, tone: "border-blue-100 dark:border-blue-800/50 bg-blue-50/70 dark:bg-blue-900/20", tint: "text-blue-600" },
  ].filter(Boolean);

  // One horizontal row that slides on its own (was a 2x2 grid).
  const quickLinksGrid = (
    <QuickTilesSlider tiles={quickTiles} media={tileMedia} />
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-28 md:pb-8">
      {/* Service Mode Selection Modal */}
      <AnimatePresence>
      {!serviceMode && (
        <motion.div
          key="mode-chooser"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25, delay: 0.1 } }}
          className="fixed inset-0 z-[9999] flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-6"
        >
          <motion.div
            role="dialog" aria-modal="true" aria-labelledby="mode-title"
            initial={{ y: "100%", opacity: 0.6 }}
            animate={{ y: 0, opacity: 1, transition: { type: "spring", damping: 26, stiffness: 260 } }}
            exit={{ y: 40, opacity: 0, scale: 0.97, transition: { duration: 0.25 } }}
            className="relative w-full max-w-md overflow-hidden rounded-t-[28px] bg-white px-5 pb-7 pt-3 text-center shadow-2xl dark:bg-slate-900 sm:rounded-[28px] sm:pt-6"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-200 dark:bg-slate-700 sm:hidden" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-blue-50 to-transparent dark:from-blue-500/10" />

            {/* Animated emblem: a soft ring pulses while the two modes orbit */}
            <div className="relative mx-auto mb-5 h-24 w-24">
              <motion.span
                className="absolute inset-0 rounded-full bg-blue-400/20"
                animate={{ scale: [1, 1.35], opacity: [0.6, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
              />
              <motion.span
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", damping: 12, stiffness: 200, delay: 0.15 }}
                className="absolute inset-2 flex items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/30"
              >
                <UserCircle className="h-9 w-9" />
              </motion.span>
              <motion.span
                className="absolute inset-0"
                animate={{ rotate: 360 }}
                transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
              >
                <span className="absolute -left-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white text-blue-600 shadow-md ring-1 ring-slate-100 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700">
                  <motion.span className="flex" animate={{ rotate: -360 }} transition={{ duration: 10, repeat: Infinity, ease: "linear" }}><Briefcase className="h-4 w-4" /></motion.span>
                </span>
                <span className="absolute -right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white text-rose-500 shadow-md ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-700">
                  <motion.span className="flex" animate={{ rotate: -360 }} transition={{ duration: 10, repeat: Infinity, ease: "linear" }}><Heart className="h-4 w-4" /></motion.span>
                </span>
              </motion.span>
            </div>

            <motion.h2 id="mode-title"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
              className="relative text-[22px] font-semibold tracking-tight text-slate-900 dark:text-white">
              How can we help you today?
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.27 }}
              className="relative mx-auto mt-1.5 max-w-xs text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              Choose a mode to get started. You can switch anytime from the home screen.
            </motion.p>

            <div className="relative mt-6 space-y-3">
              {[
                { mode: 'partner', Icon: Briefcase, title: 'Local Expert', desc: 'Verified professionals & shops', tags: ['Plumbers', 'Electricians', 'Salons'], primary: true },
                { mode: 'sewak', Icon: Heart, title: 'Sewak', desc: 'Domestic helpers & daily wagers', tags: ['Maids', 'Cooks', 'Drivers'], primary: false },
              ].map(({ mode, Icon, title, desc, tags, primary }, i) => (
                <motion.button
                  key={mode}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.32 + i * 0.08, type: "spring", damping: 22, stiffness: 260 }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setServiceMode(mode)}
                  className={`group flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-colors ${primary
                    ? 'border-blue-600 bg-blue-600 text-white shadow-lg shadow-blue-600/25 hover:bg-blue-700'
                    : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800'}`}
                >
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${primary ? 'bg-white/15' : 'bg-rose-50 text-rose-500 dark:bg-rose-500/10'}`}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold leading-tight">{title}</span>
                    <span className={`mt-0.5 block text-[12.5px] leading-snug ${primary ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>{desc}</span>
                    <span className="mt-2 flex flex-wrap gap-1">
                      {tags.map(t => (
                        <span key={t} className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-medium ${primary ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{t}</span>
                      ))}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5" />
                </motion.button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      <TopNav />

      {/* Search overlaid near the top; stays at the top while scrolling. */}
      <StickyHomeSearch>
        {(stuck) => (
          <SearchBar mode={serviceMode} glass={!stuck} bar={stuck} onSearch={handleSearch} onFilterClick={(query) => {
            let url = `/shops?mode=${serviceMode}&filterOpen=true`;
            if (query && query.trim()) url += `&search=${encodeURIComponent(query)}`;
            navigate(url);
          }} />
        )}
      </StickyHomeSearch>

      {/* New Gradient Header Section */}
      {/* z-30: above the cards in the static <main> below; the search
          (z-35) is above both, so its suggestions are never covered. The
          negative margin pulls the hero up behind the search. */}
      <div className="relative z-30 -mt-[142px] md:-mt-[66px] h-[340px] md:h-[330px] rounded-b-[2rem] shadow-lg shadow-slate-900/20">
        {/* Banner fills the whole hero area (replaces the solid colour block) */}
        <div className="absolute inset-0 z-0 rounded-b-[2rem] overflow-hidden">
          {topBanners.length === 0 && <div data-banner-loading className="h-full w-full animate-pulse bg-slate-300 dark:bg-slate-800" />}
          <PromoBannerCarousel fill banners={topBanners} defaultBanners={defaultBanners} onBannerClick={handleBannerClick} />
        </div>
        {/* Top scrim so the white search pill stays readable over any banner */}
        <div className="absolute inset-x-0 top-0 h-48 md:h-28 z-10 bg-gradient-to-b from-black/55 via-black/25 to-transparent pointer-events-none" />
      </div>

      <main className="max-w-7xl mx-auto px-5 sm:px-8 pt-2 pb-6 space-y-6">

        {/* Active Booking Tracker */}
        <RecentBookingTracker />

        {/* Global Service Mode Toggle — what each mode means, at a glance */}
        {(() => {
          const isPartner = !serviceMode || serviceMode === "partner";
          const modes = [
            { id: "partner", Icon: Briefcase, title: "Local Expert", sub: "Pro services", on: "bg-blue-600 text-white" },
            { id: "sewak", Icon: HandHeart, title: "Sewak", sub: "Home helpers", on: "bg-rose-500 text-white" },
          ];
          return (
            <div role="tablist" aria-label="Service mode" className="relative mb-6 mt-5 grid grid-cols-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-900">
              <motion.div
                aria-hidden="true"
                className="absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-xl bg-white shadow-[0_1px_4px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700"
                initial={false}
                animate={{ x: isPartner ? "0%" : "100%" }}
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
              {modes.map(({ id, Icon, title, sub, on }) => {
                const active = id === "partner" ? isPartner : !isPartner;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setServiceMode(id)}
                    className="relative z-10 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left"
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${active ? on : "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-[14px] font-semibold leading-tight ${active ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}`}>{title}</span>
                      <span className="block truncate text-[11.5px] text-slate-500 dark:text-slate-400">{sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })()}

        {(!serviceMode || serviceMode === "partner") ? (
          <div className="space-y-6">
            {/* Categories Section ("Your Nearby Experts") */}
            <section>
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="inline-block w-1.5 h-6 rounded-full bg-blue-600 dark:bg-blue-500"></span> Your Nearby Experts
                </h2>
              </div>
              <CategoryGrid showAll={false} mode={serviceMode} />
            </section>

            {/* UC-style rows: New and noteworthy + Most booked services */}
            <HomeServiceRows />

            {/* In the spotlight: admin banners placed in the spotlight */}
            <SpotlightRow onOpen={handleBannerClick} />

            {/* 🎁 Live offers carousel */}
            {homeOffers.length > 0 && (
              <section className="mt-2 mb-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
                    🎁 Offers for you
                  </h2>
                  <button
                    onClick={() => navigate("/offers")}
                    className="text-xs font-bold text-blue-600 hover:underline"
                  >
                    View all
                  </button>
                </div>
                <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 scrollbar-none snap-x">
                  {homeOffers.map((offer) => (
                    <div key={offer._id} className="snap-start">
                      <OfferCard offer={offer} compact />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Paid partner banners (managed at /admin/provider-banners); hidden when none are running here */}
            <PromoBannerCarousel banners={partnerBanners} defaultBanners={defaultBanners} onBannerClick={handleBannerClick} onBannerSeen={handleBannerSeen} />

            {/* Active Bazaar Chats (If any) */}
            {bazaarChats.length > 0 && (
              <section className="mt-2 mb-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageCircle className="w-5 h-5 text-blue-500" /> Bazaar Chats
                  </h2>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-4 -mx-5 px-5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] snap-x">
                  {bazaarChats.map((chat) => {
                    const isSeller = chat.sellerId?._id?.toString() === user?._id?.toString();
                    const otherPartyName = isSeller ? chat.buyerId?.name : chat.sellerId?.name;
                    return (
                      <Link
                        key={chat._id}
                        to={`/bazaar/${chat.adId?._id}/offer?offerId=${chat._id}`}
                        className="snap-start shrink-0 w-[240px] bg-white dark:bg-slate-900 rounded-2xl p-3 border border-slate-100 dark:border-slate-800 shadow-sm flex gap-3 items-center active:scale-95 transition-transform"
                      >
                        <div className="w-12 h-12 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                          {chat.adId?.images && chat.adId?.images[0] ? (
                            <img src={chat.adId.images[0]} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <ImageIcon className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-0.5">{isSeller ? 'Someone Interested' : 'You Offered'}</p>
                          <p className="text-xs font-black text-slate-800 dark:text-white line-clamp-1">{chat.adId?.title}</p>
                          <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">With: {otherPartyName || 'User'}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Featured Professionals */}
            {(loading || featured.length > 0) && (
              <section className="pt-2 pb-2">
                <div className="mb-3.5 flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">Top providers near you</h2>
                    <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">Verified partners, rated by customers</p>
                  </div>
                  <Link to={`/shops?mode=${serviceMode || "partner"}`} className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-[13px] font-medium text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-900">
                    View all
                  </Link>
                </div>

                <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 snap-x snap-mandatory scrollbar-hide">
                  {loading ? (
                    [...Array(4)].map((_, i) => <div key={i} className="min-w-[200px] h-[214px] bg-slate-200 dark:bg-slate-800 rounded-2xl animate-pulse shrink-0"></div>)
                  ) : (
                    featured.map((p, i) => (
                      <motion.div key={p.id} className="snap-start shrink-0 min-w-[200px] max-w-[200px]" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 6) * 0.06 }}>
                        <ServiceCard {...p} />
                      </motion.div>
                    ))
                  )}
                </div>
              </section>
            )}

            {quickLinksGrid}

          </div>
        ) : (
          /* Sewak Categories Section */
          <div className="space-y-6">
            <section>
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="inline-block w-1.5 h-6 rounded-full bg-rose-500"></span> RozSewa Verified Sewak
                </h2>
              </div>
              <CategoryGrid showAll={false} mode={serviceMode} />
            </section>

            {quickLinksGrid}
          </div>
        )}

        {/* 24/7 Emergency Banner */}
        <section className="mt-8">
          <Link
            to="/shops?category=Emergency"
            className="block rounded-2xl border border-red-100 bg-red-50 p-4 transition-transform active:scale-[0.98] dark:border-red-500/20 dark:bg-red-500/10"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                <Siren className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[16px] font-semibold text-slate-900 dark:text-white">24/7 Emergency Services</h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-red-600 ring-1 ring-red-200 dark:bg-slate-900 dark:ring-red-500/30">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-600" />
                    </span>
                    Live
                  </span>
                </div>
                <p className="mt-1 text-[12.5px] leading-snug text-slate-600 dark:text-slate-300">
                  Electrician, plumber, ambulance &amp; locksmith — help arrives fast, any time of day.
                </p>
              </div>
            </div>
            <span className="mt-3.5 flex items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5 text-[14px] font-semibold text-white">
              Book Emergency Help <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* Why RozSewa — three compact cards (kept as separate cards) */}
        <section className="pt-2">
          <h2 className="mb-3 text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">Why RozSewa?</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              { title: "Verified Pros", desc: "100% background-checked experts", icon: ShieldCheck, tone: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" },
              { title: "Fixed Pricing", desc: "No hidden costs, transparent rates", icon: Tag, tone: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400" },
              { title: "On-Time Service", desc: "Punctual & reliable doorstep service", icon: Clock, tone: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" },
            ].map((item) => (
              <div key={item.title} className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className={`p-2.5 rounded-2xl shrink-0 ${item.tone}`}>
                  <item.icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400 leading-snug">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Feedback — goes to Admin → User Feedback */}
        <FeedbackCard />
      </main>

      <BottomNav mode={serviceMode || 'partner'} />
    </div>
  );
};

export default Index;
