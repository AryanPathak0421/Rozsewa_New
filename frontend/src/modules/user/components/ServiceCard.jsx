import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Heart, Star, ShieldCheck, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import API from "@/lib/api";

// Soft theme tints for a provider without a working photo, picked from the name
// so the same provider always gets the same colour.
const TINTS = [
  "from-blue-100 to-indigo-100 text-blue-700 dark:from-blue-500/20 dark:to-indigo-500/20 dark:text-blue-300",
  "from-emerald-100 to-teal-100 text-emerald-700 dark:from-emerald-500/20 dark:to-teal-500/20 dark:text-emerald-300",
  "from-amber-100 to-orange-100 text-amber-700 dark:from-amber-500/20 dark:to-orange-500/20 dark:text-amber-300",
  "from-violet-100 to-fuchsia-100 text-violet-700 dark:from-violet-500/20 dark:to-fuchsia-500/20 dark:text-violet-300",
  "from-rose-100 to-pink-100 text-rose-700 dark:from-rose-500/20 dark:to-pink-500/20 dark:text-rose-300",
];
const tintFor = (name = "") => TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
const initialsOf = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "R";

const ServiceCard = ({ id, name, category, rating, reviews, distance, price, priceLabel = "From", image, verified, emergency }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isFavorite, setIsFavorite] = useState(false);
  // A provider's photo that fails to load shows their initials instead of a
  // broken image with its alt text.
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => { setImageFailed(false); }, [image]);

  useEffect(() => {
    if (user?.favorites) {
      setIsFavorite(user.favorites.includes(id));
    }
  }, [user, id]);

  const toggleFavorite = async (e) => {
    e.stopPropagation();
    if (!user) {
      alert("Please login to add favorites");
      return;
    }

    try {
      if (isFavorite) {
        await API.delete(`/auth/favorites/${id}`);
        setIsFavorite(false);
      } else {
        await API.post("/auth/favorites", { providerId: id });
        setIsFavorite(true);
      }
    } catch (error) {
      console.error("Failed to update favorite", error);
    }
  };

  const showPhoto = image && !imageFailed;

  return (
    <motion.div
      whileTap={{ scale: 0.98 }}
      onClick={() => navigate(`/shop/${id}`)}
      className="group relative h-[214px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-white cursor-pointer transition-shadow hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Photo */}
      <div className="relative h-[120px] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        {showPhoto ? (
          <img src={image} alt={name} loading="lazy" onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${tintFor(name)}`}>
            <span className="text-[30px] font-semibold tracking-tight">{initialsOf(name)}</span>
          </div>
        )}

        {/* Favorite */}
        <button
          type="button"
          onClick={toggleFavorite}
          aria-label={isFavorite ? "Remove from favourites" : "Add to favourites"}
          className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm transition-colors hover:text-rose-500 dark:bg-slate-900/90 dark:text-slate-200"
        >
          <Heart className={`h-4 w-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
        </button>

        {verified && (
          <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 shadow-sm dark:bg-slate-900/90">
            <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">Verified</span>
          </div>
        )}
        {emergency && (
          <span className="absolute left-2 top-2 z-10 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">24×7</span>
        )}
      </div>

      {/* Details */}
      <div className="flex h-[94px] flex-col p-3">
        <h3 className="truncate text-[14.5px] font-semibold leading-tight text-slate-900 dark:text-white">{name}</h3>
        <p className="mt-0.5 truncate text-[12px] text-slate-500 dark:text-slate-400">
          {category}
          {distance && <span className="inline-flex items-center"><span className="mx-1">·</span><MapPin className="mr-0.5 h-3 w-3" />{distance}</span>}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2">
          {rating > 0 ? (
            <span className="flex items-center gap-1 text-[12px] text-slate-700 dark:text-slate-200">
              <Star className="h-3.5 w-3.5 fill-slate-900 text-slate-900 dark:fill-white dark:text-white" />
              <span className="font-semibold">{Number(rating).toFixed(1)}</span>
              {reviews > 0 && <span className="text-slate-400">({reviews})</span>}
            </span>
          ) : (
            <span className="text-[12px] font-medium text-blue-600 dark:text-blue-400">New</span>
          )}
          <span className="truncate text-[12.5px] text-slate-900 dark:text-white">
            {price ? <>{priceLabel ? <span className="text-slate-500 dark:text-slate-400">{priceLabel} </span> : null}<span className="font-semibold">₹{price}</span></> : <span className="font-medium text-blue-600 dark:text-blue-400">View prices</span>}
          </span>
        </div>
      </div>
    </motion.div>
  );
};

export default ServiceCard;
