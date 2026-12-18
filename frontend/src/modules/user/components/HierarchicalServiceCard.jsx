import { motion } from "framer-motion";
import { Sparkles, ShieldCheck } from "lucide-react";

// Live service names carry a pricing tier the customer doesn't choose here.
const cleanName = (name = "") => name.replace(/\s*\((Standard|Basic|Premium) Service\)\s*$/i, "").replace(/\s+Standard$/i, "");

const HierarchicalServiceCard = ({ service, onBookNow }) => {
  const { name, image, description } = service;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="group flex items-start gap-4 py-5"
    >
      {/* Details */}
      <div className="min-w-0 flex-1">
        <h3 className="text-[15.5px] font-semibold leading-snug text-slate-900 dark:text-white">
          {cleanName(name)}
        </h3>
        <p className="mt-1 flex items-center gap-1 text-[12.5px] text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" /> Verified local experts
        </p>
        <div className="my-2.5 border-t border-dashed border-slate-200 dark:border-slate-700" />
        <p className="line-clamp-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
          {description || "Professional service delivered at your doorstep by verified partner experts."}
        </p>
        {/* Pricing is agreed directly with the Local Expert, so none is shown here. */}
        <p className="mt-2 text-[12.5px] text-slate-500 dark:text-slate-400">Price after inspection</p>
      </div>

      {/* Photo with the Book button over its bottom edge */}
      <div className="relative w-[104px] shrink-0 pb-4">
        <div className="h-[104px] w-[104px] overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
          {image ? (
            <img
              src={image}
              alt={name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-500/10 dark:to-indigo-500/10">
              <Sparkles className="h-8 w-8 text-blue-500/70" />
            </div>
          )}
        </div>
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={() => onBookNow(service)}
          aria-label={`Book ${cleanName(name)}`}
          className="absolute bottom-0 left-1/2 w-[84px] -translate-x-1/2 rounded-lg border border-slate-200 bg-white py-1.5 text-[13.5px] font-semibold text-blue-600 shadow-sm transition-colors hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-slate-800"
        >
          Book
        </motion.button>
      </div>
    </motion.div>
  );
};

export default HierarchicalServiceCard;
