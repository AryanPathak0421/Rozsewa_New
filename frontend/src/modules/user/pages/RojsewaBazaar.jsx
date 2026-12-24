import { whileLocating } from '@/lib/liveLocation';
import { useState, useEffect } from 'react';
import CategoryIcon from '@/components/CategoryIcon';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, MapPin, Phone, MessageCircle, X, ArrowLeft, ShoppingBag, Package, Loader2, Plus, BadgeCheck } from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import BottomNav from '@/modules/user/components/BottomNav';
import TopNav from '@/modules/user/components/TopNav';
import PageHeader from '@/modules/user/components/PageHeader';
import { useScrollLock } from '@/lib/scrollLock';

const RojsewaBazaar = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  // What matched in total, and the towns and categories to offer as filters.
  const [itemsTotal, setItemsTotal] = useState(0);
  const [facets, setFacets] = useState({ cities: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [subCategoryFilter, setSubCategoryFilter] = useState('');
  // Full category docs (with each one's own subCategories) — the live-ad
  // facets only distinct the categories actually in stock, not their
  // subcategory lists.
  const [categoryDetails, setCategoryDetails] = useState([]);
  const [radiusFilter, setRadiusFilter] = useState(0); // 0 means 'All'
  const [selectedItem, setSelectedItem] = useState(null);
  const [showContact, setShowContact] = useState(false);
  const { userLocation, detectLocation } = useAuth(); // for radius calc

  useScrollLock(!!selectedItem);

  // The filters are the server's question now, so changing one is a request.
  // Typing waits for a pause rather than firing per keystroke.
  useEffect(() => {
    const t = setTimeout(() => fetchBazaarItems(), search ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, cityFilter, categoryFilter, subCategoryFilter]);

  useEffect(() => {
    api.get('/bazaar/categories')
      .then(res => setCategoryDetails(res.data?.data || []))
      .catch(() => { /* the subcategory row simply stays empty */ });
  }, []);

  const fetchBazaarItems = async () => {
    try {
      setLoading(true);
      // The search, the town and the category are the server's question: a
      // browser can only ever filter the page it was sent.
      const [res, facetsRes] = await Promise.all([
        api.get('/bazaar/live', {
          params: {
            ...(search ? { search } : {}),
            ...(cityFilter ? { city: cityFilter } : {}),
            ...(categoryFilter ? { category: categoryFilter } : {}),
            ...(categoryFilter && subCategoryFilter ? { subCategory: subCategoryFilter } : {}),
            limit: 60
          }
        }),
        api.get('/bazaar/live-facets')
      ]);
      if (res.data.success) {
        setItems(res.data.data);
        setItemsTotal(res.data.count ?? res.data.data.length);
      }
      if (facetsRes.data.success) setFacets(facetsRes.data.data);
    } catch (err) {
      console.error('Failed to load bazaar items:', err);
    } finally {
      setLoading(false);
    }
  };

  // Haversine formula for distance
  const getDistanceInKm = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 9999;
    const R = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
              Math.sin(dLon/2) * Math.sin(dLon/2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)));
  };

  // The server answered the search, the town and the category. Distance is
  // still worked out here, because it depends on where this browser is.
  const filteredItems = items.filter(item => {
    let matchRadius = true;
    if (radiusFilter > 0 && userLocation?.lat && userLocation?.lng && item.location?.coordinates) {
      const [lng, lat] = item.location.coordinates;
      const dist = getDistanceInKm(userLocation.lat, userLocation.lng, lat, lng);
      matchRadius = dist <= radiusFilter;
    }

    return matchRadius;
  });

  // The towns and categories that have something for sale, which one page of
  // listings cannot know.
  const uniqueCities = facets.cities.length
    ? facets.cities
    : [...new Set(items.map(i => i.location?.city).filter(Boolean))];
  const uniqueCategories = facets.categories.length
    ? facets.categories
    : [...new Set(items.map(i => i.category).filter(Boolean))];
  const activeSubCategories = categoryFilter
    ? (categoryDetails.find(c => c.name === categoryFilter)?.subCategories || [])
    : [];

  // Chip look for the filter rows: dark when chosen, outlined otherwise.
  const chip = (active) =>
    `shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${active
      ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"}`;
  // Of everything that matched, not of the page in hand — unless a distance
  // filter is narrowing it further here.
  const shown = radiusFilter > 0 ? filteredItems.length : itemsTotal;

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-28">
      <PageHeader
        title="RozSewa Bazaar"
        subtitle="Verified second-hand items near you"
        back="/home"
        right={(
          <button
            type="button"
            onClick={() => navigate('/scrap/add')}
            className="flex items-center gap-1 rounded-full bg-blue-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Sell
          </button>
        )}
      />

      <div className="mx-auto max-w-2xl px-4">
        {/* Search */}
        <div className="relative mt-1">
          <Search className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search for phones, furniture, bikes…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-[14px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-600">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Distance */}
        <div className="-mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide">
          {[0, 5, 10, 20, 50].map(dist => (
            <button
              key={dist}
              onClick={() => {
                setRadiusFilter(dist);
                if (dist > 0 && !userLocation?.lat) whileLocating(() => detectLocation());
              }}
              className={chip(radiusFilter === dist)}
            >
              {dist === 0 ? (
                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> Everywhere</span>
              ) : `Within ${dist} km`}
            </button>
          ))}
        </div>

        {/* Categories — the ones that have something for sale */}
        {uniqueCategories.length > 0 && (
          <div className="-mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide">
            {[{ name: '', label: 'All', icon: 'Store' }, ...uniqueCategories.map(cat => ({
              name: cat,
              label: cat,
              icon: categoryDetails.find(c => c.name === cat)?.icon,
            }))].map(cat => (
              <button
                key={cat.name || 'all'}
                onClick={() => { setCategoryFilter(cat.name === categoryFilter ? '' : cat.name); setSubCategoryFilter(''); }}
                className={`${chip(categoryFilter === cat.name)} flex items-center gap-1.5 pl-2`}
              >
                <span className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <CategoryIcon icon={cat.icon} label={cat.label} className="h-3.5 w-3.5" />
                </span>
                {cat.label}
              </button>
            ))}
          </div>
        )}

        {/* Type — only once a category narrows it down */}
        {categoryFilter && activeSubCategories.length > 0 && (
          <div className="-mx-4 mt-2 flex items-center gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide">
            <button onClick={() => setSubCategoryFilter('')} className={chip(!subCategoryFilter)}>All types</button>
            {activeSubCategories.map(sub => (
              <button key={sub} onClick={() => setSubCategoryFilter(sub === subCategoryFilter ? '' : sub)} className={chip(subCategoryFilter === sub)}>
                {sub}
              </button>
            ))}
          </div>
        )}

        <p className="mb-3 mt-4 text-[13px] text-slate-500 dark:text-slate-400">
          {loading ? 'Looking for items…' : `${shown} ${shown === 1 ? 'item' : 'items'}`}
        </p>

        {/* Items */}
        {loading ? (
          <div className="grid grid-cols-2 items-start gap-x-3 gap-y-5">
            {[...Array(4)].map((_, i) => (
              <div key={i}>
                <div className="aspect-square animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="mt-2 h-4 w-16 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                <div className="mt-1.5 h-3 w-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-900">
              <ShoppingBag className="h-8 w-8 text-slate-400" />
            </div>
            <p className="mt-4 text-[16px] font-semibold text-slate-900 dark:text-white">No items found</p>
            <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">Try a different search or distance — or be the first to sell here.</p>
            <button
              type="button"
              onClick={() => navigate('/scrap/add')}
              className="mt-5 flex items-center gap-1.5 rounded-xl border border-slate-300 px-5 py-2.5 text-[14px] font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-900"
            >
              <Plus className="h-4 w-4" /> Sell an item
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 items-start gap-x-3 gap-y-5">
            {filteredItems.map((item, i) => (
              <motion.button
                type="button"
                key={item._id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.04 }}
                onClick={() => setSelectedItem(item)}
                className="group text-left"
              >
                <div className="relative aspect-square overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-900">
                  {item.images && item.images[0] ? (
                    <img src={item.images[0]} alt={item.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Package className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                    </div>
                  )}
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 shadow-sm">
                    <BadgeCheck className="h-3 w-3" /> Verified
                  </span>
                  {item.condition && (
                    <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      {item.condition}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-[15px] font-semibold text-slate-900 dark:text-white">₹{Number(item.price || 0).toLocaleString('en-IN')}</p>
                <h3 className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-slate-700 dark:text-slate-300">{item.title}</h3>
                <p className="mt-1 truncate text-[11.5px] text-slate-400">
                  {[item.sellerId?.name, item.location?.city].filter(Boolean).join(' · ') || 'Seller'}
                </p>
              </motion.button>
            ))}
          </div>
        )}
      </div>

      {/* Item Detail Bottom Sheet */}
      <AnimatePresence>
        {selectedItem && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => { setSelectedItem(null); setShowContact(false); }}
              className="fixed inset-0 bg-black/60 z-[60] backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-950 z-[70] rounded-t-[32px] max-h-[92vh] overflow-y-auto shadow-[0_-10px_40px_rgba(0,0,0,0.1)] [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
              onClick={e => e.stopPropagation()}
            >
              {/* Drag handle */}
              <div className="sticky top-0 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl pt-4 pb-2 z-20 rounded-t-[32px]">
                <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-900 rounded-full mx-auto mb-2" />
                <button
                  onClick={() => { setSelectedItem(null); setShowContact(false); }}
                  className="absolute right-4 top-4 w-8 h-8 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 pb-32 space-y-6 mt-1">
                {/* Images Gallery */}
                {selectedItem.images && selectedItem.images.length > 0 && (
                  <div className="flex gap-3 overflow-x-auto pb-2 -mx-5 px-5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] snap-x">
                    {selectedItem.images.map((img, i) => (
                      <div key={i} className="snap-center rounded-[24px] overflow-hidden shrink-0 border border-slate-100 dark:border-slate-800 w-[92%] aspect-[4/3] bg-slate-50 dark:bg-slate-900 shadow-sm relative">
                        <img src={img} alt="" className="w-full h-full object-contain" />
                        <div className="absolute bottom-3 right-3 backdrop-blur-md bg-black/50 text-white text-[10px] font-semibold px-3 py-1.5 rounded-full">
                          {i + 1} / {selectedItem.images.length}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Title & Price Header */}
                <div>
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <h2 className="text-2xl font-semibold text-slate-900 dark:text-white leading-tight">{selectedItem.title}</h2>
                    <div className="text-right shrink-0">
                      <p className="text-2xl font-semibold text-blue-600 dark:text-blue-400 leading-none">₹{selectedItem.price}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-100 dark:bg-emerald-900/30 dark:border-emerald-800/50 dark:text-emerald-400 px-2.5 py-1 rounded-full flex items-center gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div> Verified
                    </span>
                    <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 dark:bg-slate-900 dark:text-slate-300 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800">
                      {selectedItem.condition}
                    </span>
                  </div>
                </div>

                {/* Description */}
                {selectedItem.description && (
                  <div className="bg-slate-50 dark:bg-slate-900 rounded-[20px] p-4 border border-slate-100 dark:border-slate-800">
                    <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed font-medium">{selectedItem.description}</p>
                  </div>
                )}

                {/* Condition & Seller */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Posted Date */}
                  <div className="flex items-center gap-3 p-3 bg-white dark:bg-slate-950 rounded-[20px] border border-slate-200 dark:border-slate-800 shadow-sm">
                    <div className="w-10 h-10 bg-green-50 dark:bg-green-900/20 rounded-xl flex items-center justify-center shrink-0">
                      <span className="text-base">📅</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] font-semibold text-slate-400 mb-0.5">Posted</p>
                      <p className="text-[11px] font-semibold text-slate-800 dark:text-white line-clamp-1 truncate">
                        {new Date(selectedItem.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </p>
                    </div>
                  </div>

                  {/* Seller Info */}
                  <div className="flex items-center gap-3 p-3 bg-white dark:bg-slate-950 rounded-[20px] border border-slate-200 dark:border-slate-800 shadow-sm">
                    <div className="w-10 h-10 bg-blue-50 dark:bg-blue-900/20 rounded-xl flex items-center justify-center shrink-0">
                      <span className="text-base font-semibold text-blue-600">
                        {selectedItem.sellerId?.name?.charAt(0) || 'S'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] font-semibold text-slate-400 mb-0.5">Seller</p>
                      <p className="text-[11px] font-semibold text-slate-800 dark:text-white line-clamp-1 truncate">{selectedItem.sellerId?.name || 'User'}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fixed Footer for Actions */}
              <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl border-t border-slate-100 dark:border-slate-800 shadow-[0_-10px_20px_rgba(0,0,0,0.05)] z-30">
                  {(() => {
                    const currentUserId = user?._id || user?.id || user?.user?._id || user?.user?.id;
                    const sellerIdStr = selectedItem.sellerId?._id?.toString() || selectedItem.sellerId?.toString();
                    const isOwner = !!(currentUserId && sellerIdStr && currentUserId.toString() === sellerIdStr);

                    return isOwner ? (
                      <button
                        disabled
                        className="w-full py-4 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-500 font-semibold rounded-2xl cursor-not-allowed text-sm"
                      >
                        Your Advertisement
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          navigate(`/bazaar/${selectedItem._id}/offer`);
                        }}
                        className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-[20px] active:scale-[0.98] transition-all shadow-[0_4px_20px_0_rgba(37,99,235,0.4)] flex items-center justify-center gap-2 text-sm"
                      >
                        <MessageCircle className="w-5 h-5 fill-white/20" />
                        Make an Offer
                      </button>
                    );
                  })()}
                  <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-2 text-center font-bold">
                    Direct contact details are hidden until offer is accepted.
                  </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <BottomNav />
    </div>
  );
};

export default RojsewaBazaar;
