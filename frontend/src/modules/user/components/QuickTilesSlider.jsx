import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import HomeTileMedia from "@/components/HomeTileMedia";

const AUTO_MS = 3500;
const PAUSE_AFTER_TOUCH_MS = 6000;

/**
 * The home quick tiles (Bazaar, Insta Work, Refer & Earn, Sell Scrap) as one
 * horizontal row that slides on its own. A tile the admin gave media (Admin →
 * Home Tiles Media) shows that media; the others are icon cards. A swipe
 * pauses the auto-slide for a few seconds.
 */
const QuickTilesSlider = ({ tiles, media = {} }) => {
  const rowRef = useRef(null);
  const [active, setActive] = useState(0);
  // Media that would not load (a deleted file, a dead link): those tiles go
  // back to their icon card instead of a broken picture.
  const [failed, setFailed] = useState([]);
  const activeRef = useRef(0);
  const pausedUntil = useRef(0);

  // Scrolls only the row, never the page.
  const goTo = (i) => {
    const row = rowRef.current;
    const card = row?.children[i];
    if (!row || !card) return;
    const left = row.scrollLeft + (card.getBoundingClientRect().left - row.getBoundingClientRect().left) - 20;
    row.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  };

  useEffect(() => {
    if (tiles.length < 2) return undefined;
    const t = setInterval(() => {
      if (Date.now() < pausedUntil.current || document.hidden) return;
      const next = (activeRef.current + 1) % tiles.length;
      activeRef.current = next;
      setActive(next);
      goTo(next);
    }, AUTO_MS);
    return () => clearInterval(t);
  }, [tiles.length]);

  // Keep the dots in step when the row is swiped by hand.
  const onScroll = () => {
    const row = rowRef.current;
    if (!row) return;
    const box = row.getBoundingClientRect();
    const centre = box.left + box.width / 2;
    let best = 0;
    let bestDist = Infinity;
    [...row.children].forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - centre);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    activeRef.current = best;
    setActive(best);
  };
  const pause = () => { pausedUntil.current = Date.now() + PAUSE_AFTER_TOUCH_MS; };

  if (!tiles.length) return null;

  return (
    <section className="pt-2 pb-5" aria-label="Quick links">
      <div
        ref={rowRef}
        onScroll={onScroll}
        onTouchStart={pause}
        onPointerDown={pause}
        onWheel={pause}
        className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1 scrollbar-hide"
      >
        {tiles.map(({ key, to, title, sub, Icon, tone, tint }) => {
          const m = failed.includes(media[key]?.mediaUrl) ? null : media[key];
          return (
            <Link
              key={key}
              to={to}
              data-quick-tile={key}
              className="relative h-[180px] w-[80%] max-w-[340px] shrink-0 snap-start overflow-hidden rounded-2xl active:scale-[0.98] transition-transform"
            >
              {m ? (
                <div className="absolute inset-0 bg-slate-200 dark:bg-slate-800" data-tile-media={m.mediaType}>
                  <HomeTileMedia mediaType={m.mediaType} mediaUrl={m.mediaUrl} title={title} sub={sub} onError={() => setFailed((f) => [...f, m.mediaUrl])} />
                </div>
              ) : (
                <div className={`flex h-full flex-col justify-between border p-4 rounded-2xl ${tone}`}>
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm dark:bg-slate-900">
                      <Icon className={`h-6 w-6 ${tint}`} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-[16px] leading-tight text-slate-900 dark:text-white">{title}</h3>
                      <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">{sub}</p>
                    </div>
                  </div>
                  <span className="flex items-center gap-1 self-end text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                    Open <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              )}
            </Link>
          );
        })}
      </div>

      {tiles.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
          {tiles.map((t, i) => (
            <span
              key={t.key}
              className={`h-1.5 rounded-full transition-all ${i === active ? "w-5 bg-slate-800 dark:bg-white" : "w-1.5 bg-slate-300 dark:bg-slate-600"}`}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default QuickTilesSlider;
