import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useScrollLock } from "@/lib/scrollLock";
import * as LucideIcons from "lucide-react";
import { useNavigate } from "react-router-dom";
import API from "@/lib/api";

const defaultCategories = [
  { name: "Salon", icon: "Scissors", color: "bg-pink-50 text-pink-600" },
  { name: "AC Repair", icon: "Wrench", color: "bg-blue-50 text-blue-600" },
  { name: "Electrician", icon: "Zap", color: "bg-yellow-50 text-yellow-700" },
  { name: "Plumber", icon: "Droplets", color: "bg-cyan-50 text-cyan-600" },
  { name: "Painter", icon: "Paintbrush", color: "bg-purple-50 text-purple-600" },
  { name: "Home Maint.", icon: "Home", color: "bg-green-50 text-green-600" },
  { name: "Medical", icon: "Stethoscope", color: "bg-red-50 text-red-600" },
  { name: "Mechanic", icon: "Car", color: "bg-orange-50 text-orange-600" },
  { name: "Decoration", icon: "Flower2", color: "bg-rose-50 text-rose-600" },
  { name: "Pandit", icon: "BookOpen", color: "bg-amber-50 text-amber-700" },
];

// A distinct icon + soft colour for each service, matched by keyword so every
// category looks different even when the admin hasn't uploaded a category image.
const CATEGORY_STYLES = [
  { k: ["clean", "maid", "housekeep", "sofa clean"], Icon: LucideIcons.Sparkles, tint: "text-emerald-600 dark:text-emerald-400" },
  { k: ["plumb", "water", "tap", "pipe", "bath"], Icon: LucideIcons.Wrench, tint: "text-sky-600 dark:text-sky-400" },
  { k: ["interior", "decor", "furnish"], Icon: LucideIcons.Sofa, tint: "text-violet-600 dark:text-violet-400" },
  { k: ["paint"], Icon: LucideIcons.Paintbrush, tint: "text-orange-600 dark:text-orange-400" },
  { k: ["electric", "wiring", "light"], Icon: LucideIcons.Zap, tint: "text-amber-600 dark:text-amber-400" },
  { k: ["ac", "air", "cool", "fridge"], Icon: LucideIcons.Wind, tint: "text-cyan-600 dark:text-cyan-400" },
  { k: ["salon", "beauty", "spa", "hair", "makeup"], Icon: LucideIcons.Scissors, tint: "text-pink-600 dark:text-pink-400" },
  { k: ["carpenter", "wood", "furniture"], Icon: LucideIcons.Hammer, tint: "text-amber-700 dark:text-amber-400" },
  { k: ["pest", "termite"], Icon: LucideIcons.Bug, tint: "text-lime-600 dark:text-lime-400" },
  { k: ["appliance", "mechanic", "car", "vehicle"], Icon: LucideIcons.Car, tint: "text-indigo-600 dark:text-indigo-400" },
  { k: ["medical", "doctor", "health", "nurse"], Icon: LucideIcons.Stethoscope, tint: "text-red-600 dark:text-red-400" },
  { k: ["pandit", "pooja", "priest"], Icon: LucideIcons.BookOpen, tint: "text-amber-700 dark:text-amber-400" },
];
const PALETTE = [
  "text-blue-600 dark:text-blue-400",
  "text-emerald-600 dark:text-emerald-400",
  "text-violet-600 dark:text-violet-400",
  "text-pink-600 dark:text-pink-400",
  "text-amber-600 dark:text-amber-400",
  "text-cyan-600 dark:text-cyan-400",
];
const styleFor = (cat, i) => {
  const n = (cat?.name || "").toLowerCase();
  const m = CATEGORY_STYLES.find((s) => s.k.some((w) => n.includes(w)));
  if (m) return m;
  const Icon = LucideIcons[cat?.icon] || LucideIcons.LayoutGrid;
  return { Icon, tint: PALETTE[i % PALETTE.length] };
};

const CategoryGrid = ({ showAll = true, mode = "partner", searchQuery = "" }) => {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  // "All services" sheet: the categories that don't fit in the first row.
  const [showSheet, setShowSheet] = useState(false);
  useScrollLock(showSheet);

  useEffect(() => {
    fetchCategories();
  }, [mode]);

  const fetchCategories = async () => {
    try {
      const { data } = await API.get(`/public/categories?mode=${mode}`);
      if (data && Array.isArray(data)) {
        setCategories(data);
      } else {
        setCategories([]);
      }
    } catch (err) {
      console.error("Failed to fetch categories:", err);
      setCategories([]);
    } finally {
      setLoading(false);
    }
  };

  const getIcon = (iconName) => {
    // Dynamically get Lucide icon or fallback to Layers
    const Icon = LucideIcons[iconName] || LucideIcons.Layers;
    return <Icon className="h-6 w-6" />;
  };

  // Premium Glass Palette for Dark Theme
  const themes = [
    { bg: "bg-emerald-500/10", border: "border-emerald-500/20", icon: "text-emerald-400", shadow: "shadow-emerald-500/20" },
    { bg: "bg-blue-500/10", border: "border-blue-500/20", icon: "text-blue-400", shadow: "shadow-blue-500/20" },
    { bg: "bg-pink-500/10", border: "border-pink-500/20", icon: "text-pink-400", shadow: "shadow-pink-500/20" },
    { bg: "bg-amber-500/10", border: "border-amber-500/20", icon: "text-amber-400", shadow: "shadow-amber-500/20" },
    { bg: "bg-violet-500/10", border: "border-violet-500/20", icon: "text-violet-400", shadow: "shadow-violet-500/20" },
    { bg: "bg-rose-500/10", border: "border-rose-500/20", icon: "text-rose-400", shadow: "shadow-rose-500/20" },
    { bg: "bg-cyan-500/10", border: "border-cyan-500/20", icon: "text-cyan-400", shadow: "shadow-cyan-500/20" },
    { bg: "bg-orange-500/10", border: "border-orange-500/20", icon: "text-orange-400", shadow: "shadow-orange-500/20" },
    { bg: "bg-indigo-500/10", border: "border-indigo-500/20", icon: "text-indigo-400", shadow: "shadow-indigo-500/20" },
    { bg: "bg-teal-500/10", border: "border-teal-500/20", icon: "text-teal-400", shadow: "shadow-teal-500/20" },
  ];

  const filteredCategories = categories.filter(cat => 
    !searchQuery || cat.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Collapsed: the first five, then an "All services" tile that opens the
  // rest in a sheet (Urban Company style). Six or fewer all fit.
  const collapsed = !showAll && filteredCategories.length > 6;
  const displayList = collapsed ? filteredCategories.slice(0, 5) : filteredCategories;
  const restList = collapsed ? filteredCategories.slice(5) : [];

  if (loading) return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-4 pb-4 items-stretch">
      {[...Array(6)].map((_, i) => (
        <div key={i} className="flex flex-col items-center gap-2 w-full">
          <div className="w-[85%] aspect-square bg-slate-200 dark:bg-slate-800 rounded-full animate-pulse mx-auto"></div>
          <div className="h-3 w-16 bg-slate-200 dark:bg-slate-800 rounded-full animate-pulse mt-1"></div>
        </div>
      ))}
    </div>
  );

  if (categories.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800">
        <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-3">
          <LucideIcons.Layers className="w-6 h-6 text-slate-400" />
        </div>
        <p className="text-sm font-bold text-slate-600 dark:text-slate-400">No services available yet</p>
        <p className="text-xs text-slate-500 mt-1">Check back later for new updates.</p>
      </div>
    );
  }

  const renderCategory = (cat, i, isGrid = true) => {
    const st = styleFor(cat, i);
    return (
      <motion.button
        key={cat._id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: i * 0.05 }}
        whileTap={!cat.isComingSoon ? { scale: 0.95 } : {}}
        onClick={() => {
          if (!cat.isComingSoon) {
            if (cat.businessModel === 'lead') {
              navigate(`/submit-lead?category=${cat._id}&name=${encodeURIComponent(cat.name)}`);
            } else if (mode === "sewak") {
              navigate(`/sewak-services?category=${encodeURIComponent(cat.name)}`);
            } else {
              navigate(`/subcategory?categoryId=${cat._id}&category=${encodeURIComponent(cat.name)}&mode=partner`);
            }
          }
        }}
        className={`group relative flex flex-col items-center text-center w-full h-full transition-all ${cat.isComingSoon ? "cursor-not-allowed opacity-60 grayscale" : ""}`}
      >
        {cat.isComingSoon && (
          <span className="absolute top-1 right-1 z-20 rounded-full bg-slate-900/85 dark:bg-black/85 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-black uppercase tracking-wide text-white shadow-sm">
            Coming Soon
          </span>
        )}
        <div className={`relative flex items-center justify-center w-full aspect-square rounded-2xl bg-[#f3f3f6] dark:bg-slate-800/80 mb-2 transition-transform duration-300 group-hover:scale-[1.02] mx-auto overflow-hidden shrink-0`}>
          {cat.image ? (
            <img src={cat.image} alt={cat.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <st.Icon className={`w-9 h-9 ${st.tint}`} strokeWidth={2} />
          )}
        </div>

        <div className={`flex-1 flex items-center justify-center w-full px-1 pb-1`}>
          <span className={`text-[11px] sm:text-[12px] font-semibold leading-[1.2] line-clamp-3 ${cat.isComingSoon ? "text-slate-500" : "text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white"}`}>
            {cat.name}
          </span>
        </div>
      </motion.button>
    );
  };

  return (
    <>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-4 pb-4 items-stretch">
        {displayList.map((cat, i) => (
          <div className="flex w-full h-full" key={cat._id}>
            {renderCategory(cat, i, true)}
          </div>
        ))}
        {collapsed && (
          <div className="flex w-full h-full">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowSheet(true)}
              className="group relative flex flex-col items-center text-center w-full h-full"
              aria-haspopup="dialog"
            >
              <div className="relative flex items-center justify-center w-full aspect-square rounded-2xl bg-[#f3f3f6] dark:bg-slate-800/80 mb-2 mx-auto shrink-0">
                <LucideIcons.Grip className="w-9 h-9 text-slate-700 dark:text-slate-200" strokeWidth={2.25} />
              </div>
              <div className="flex-1 flex items-center justify-center w-full px-1 pb-1">
                <span className="text-[11px] sm:text-[12px] font-semibold leading-[1.2] text-slate-700 dark:text-slate-200">All services</span>
              </div>
            </motion.button>
          </div>
        )}
      </div>

      {/* All services sheet: the remaining categories */}
      <AnimatePresence>
        {showSheet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowSheet(false)}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label="All services"
              className="relative flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900 sm:rounded-3xl"
            >
              <button
                type="button"
                onClick={() => setShowSheet(false)}
                aria-label="Close"
                className="absolute -top-12 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-900 shadow dark:bg-slate-800 dark:text-white"
              >
                <LucideIcons.X className="h-5 w-5" />
              </button>
              <h3 className="px-5 pb-3 pt-5 text-[20px] font-semibold text-slate-900 dark:text-white">All services</h3>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 items-stretch">
                  {restList.map((cat, i) => (
                    <div className="flex w-full h-full" key={cat._id}>
                      {renderCategory(cat, i + 5, true)}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default CategoryGrid;
