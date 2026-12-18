import { useEffect, useRef, useState } from "react";

/**
 * Holds the home search: it starts over the banner, then stays at the top
 * while the page scrolls (below the navbar on desktop). Calls its child with
 * `stuck` so the box can change its look once it is off the banner.
 *
 * It sits before the hero in the page, not inside it: a sticky element never
 * leaves its parent, so inside the 340px hero it would scroll away with it.
 * The hero's negative margin (-142px phone, -66px desktop) is this spacer
 * plus this box, so change them together.
 */
const StickyHomeSearch = ({ children }) => {
  const ref = useRef(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setStuck(el.getBoundingClientRect().top <= parseFloat(getComputedStyle(el).top) + 1);
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);

  return (
    <>
      {/* On phones the home header is laid over the banner (see TopNav), so
          the search starts below it. */}
      <div aria-hidden="true" className="h-[88px] md:h-3" />
      <div ref={ref} data-home-search={stuck ? "stuck" : "banner"} className="sticky top-2 z-[35] h-[54px] md:top-[81px]">
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 -bottom-2 -top-2 border-b border-slate-200/80 bg-white/95 shadow-sm backdrop-blur-md transition-opacity duration-200 dark:border-slate-800 dark:bg-slate-950/95 ${stuck ? "opacity-100" : "pointer-events-none opacity-0"}`}
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-8">{children(stuck)}</div>
      </div>
    </>
  );
};

export default StickyHomeSearch;
