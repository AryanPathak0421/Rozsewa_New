import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Wrench, Clock, Wallet, TrendingUp, Inbox, GraduationCap, Package, Star, Users,
  BadgeCheck, FileCheck2, Megaphone, Headset, Settings, LayoutGrid
} from "lucide-react";
import API from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { tilesFor, tileStatus } from "@/lib/businessTiles";

const BLUE = "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300";
const GREEN = "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300";
const AMBER = "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300";
const VIOLET = "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300";
const ROSE = "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300";
const SLATE = "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300";

const LOOK = {
  "/provider/services": [Wrench, BLUE],
  "/provider/availability": [Clock, AMBER],
  "/provider/wallet": [Wallet, GREEN],
  "/provider/earnings": [TrendingUp, GREEN],
  "/provider/leads": [Inbox, VIOLET],
  "/provider/skill-sessions": [GraduationCap, VIOLET],
  "/provider/kit-store": [Package, ROSE],
  "/provider/reviews": [Star, AMBER],
  "/provider/staff": [Users, BLUE],
  "/provider/99card": [BadgeCheck, BLUE],
  "/provider/documents": [FileCheck2, VIOLET],
  "/provider/banner-promotions": [Megaphone, ROSE],
  "/provider/support": [Headset, BLUE],
  "/provider/settings": [Settings, SLATE],
};

const LINE = {
  act: "font-medium text-amber-700 dark:text-amber-300",
  new: "font-medium text-blue-600 dark:text-blue-300",
};
const DOT = { act: "bg-amber-500", new: "bg-blue-600 dark:bg-blue-400" };

const BusinessTiles = ({ hideTitle = false }) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const isSewak = user?.providerCategory === "sewak";
  const [menu, setMenu] = useState(null);
  const [summary, setSummary] = useState(null);

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await API.get("/provider/business-summary");
      setSummary(data);
    } catch (err) {
      // The tiles still work; they show their plain description.
    }
  }, []);

  useEffect(() => {
    API.get("/provider/menu").then(({ data }) => setMenu(data)).catch(() => {});
    loadSummary();
    // A lead, a review or a reply from support changes a line here.
    window.addEventListener("NEW_NOTIFICATION", loadSummary);
    return () => window.removeEventListener("NEW_NOTIFICATION", loadSummary);
  }, [loadSummary]);

  const tiles = useMemo(() => tilesFor(menu, isSewak), [menu, isSewak]);
  // Full rows on wider screens, whatever the number of tiles.
  const columns = tiles.length % 5 === 0 ? "lg:grid-cols-5" : "sm:grid-cols-3 lg:grid-cols-4";

  return (
    <section className={hideTitle ? "" : "space-y-4"}>
      <h2 className={hideTitle ? "sr-only" : "text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white"}>Manage your business</h2>
      <div className={`grid grid-cols-2 gap-3 ${columns}`}>
        {tiles.map((tile) => {
          const [Icon, tint] = LOOK[tile.path] || [LayoutGrid, SLATE];
          const status = tileStatus(tile.path, summary);
          return (
            <Link
              key={tile.path}
              to={tile.path}
              // The page's back arrow returns to where the tile was opened.
              state={{ from: pathname }}
              className="relative flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-3 transition-[transform,border-color] duration-200 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.97] dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-white/20"
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tint}`}>
                <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
              </span>
              {DOT[status?.tone] && <span className={`absolute right-3 top-3 h-2 w-2 rounded-full ${DOT[status.tone]}`} aria-hidden="true" />}
              <h3 className="mt-2.5 truncate text-[14.5px] font-semibold leading-tight text-slate-900 dark:text-white">{tile.title}</h3>
              <p className={`mt-1 truncate text-[12.5px] leading-tight ${LINE[status?.tone] || "text-slate-500 dark:text-slate-400"}`}>
                {status?.text || tile.desc}
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

export default BusinessTiles;
