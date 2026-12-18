import { useEffect, useState } from "react";
import API from "@/lib/api";
import { mediaUrl } from "@/lib/bannerTracking";

/**
 * "In the spotlight": admin banners placed in the spotlight (Admin → App
 * Banners → Where to show). Each card is the banner's picture or video with
 * its description as the small line, the headline, and the button text as a
 * button. Hidden when there are none.
 */
const SpotlightRow = ({ onOpen }) => {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let alive = true;
    API.get("/public/banners", { params: { placement: "spotlight" } })
      .then(({ data }) => {
        if (!alive) return;
        setItems((Array.isArray(data) ? data : []).map((b) => ({
          id: b._id,
          label: b.description || "",
          title: b.title || "",
          cta: b.ctaText || "",
          link: b.ctaLink || "/shops",
          image: mediaUrl(b.imageUrl || b.image),
          video: b.videoUrl ? mediaUrl(b.videoUrl) : null,
        })));
      })
      .catch(() => { /* the home page is fine without it */ });
    return () => { alive = false; };
  }, []);

  if (!items.length) return null;

  return (
    <section>
      <h2 className="mb-3.5 text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">In the spotlight</h2>
      <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1 scrollbar-hide">
        {items.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onOpen({ link: s.link })}
            className="relative h-[180px] w-[85%] max-w-[360px] shrink-0 snap-start overflow-hidden rounded-2xl bg-slate-200 text-left dark:bg-slate-800"
          >
            {s.video ? (
              <video src={s.video} poster={s.image || undefined} className="absolute inset-0 h-full w-full object-cover" autoPlay muted loop playsInline aria-hidden="true" />
            ) : (
              <img src={s.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/30 to-transparent" />
            <div className="relative flex h-full max-w-[65%] flex-col justify-between p-4">
              <div>
                {s.label && <p className="line-clamp-1 text-[12px] text-white/90">{s.label}</p>}
                <p className="mt-1 line-clamp-2 text-[21px] font-semibold leading-tight text-white">{s.title}</p>
              </div>
              {s.cta && (
                <span className="w-fit rounded-lg bg-white px-3.5 py-1.5 text-[13px] font-semibold text-slate-900 shadow">{s.cta}</span>
              )}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

export default SpotlightRow;
