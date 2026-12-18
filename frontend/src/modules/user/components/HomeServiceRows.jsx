import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Star, Sparkles } from "lucide-react";
import API from "@/lib/api";

// Urban-Company-style home rows, fed by GET /public/home-services:
//  - "New and noteworthy": newest admin-catalogue services with a picture.
//  - "Most booked services": counted from real bookings, with the real average
//    rating and the lowest price a verified partner charges today.
// A row with nothing to show is left out rather than padded with made-up items.
const searchFor = (name) => `/shops?mode=partner&search=${encodeURIComponent(name)}`;

const Tile = ({ image, name, className = "" }) => (
  <div className={`overflow-hidden rounded-xl bg-[#f3f3f6] dark:bg-slate-800 ${className}`}>
    {image ? (
      <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
    ) : (
      <div className="flex h-full w-full items-center justify-center">
        <Sparkles className="h-7 w-7 text-slate-400" aria-label={name} />
      </div>
    )}
  </div>
);

const RowHeader = ({ title }) => (
  <h2 className="mb-3.5 text-[20px] font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
);

const HomeServiceRows = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    API.get("/public/home-services")
      .then(({ data: d }) => { if (alive) setData(d); })
      .catch(() => { if (alive) setData({ newest: [], mostBooked: [] }); });
    return () => { alive = false; };
  }, []);

  if (!data) {
    return (
      <div className="-mx-5 flex gap-3 overflow-hidden px-5">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-[104px] w-[104px] shrink-0 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ))}
      </div>
    );
  }

  const { newest = [], mostBooked = [] } = data;
  if (!newest.length && !mostBooked.length) return null;

  return (
    <div className="space-y-8">
      {newest.length > 0 && (
        <section>
          <RowHeader title="New and noteworthy" />
          <div className="-mx-5 flex items-start gap-3 overflow-x-auto px-5 pb-1 snap-x scroll-px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {newest.map((s) => (
              <button
                key={s.id}
                onClick={() => navigate(searchFor(s.name))}
                className="w-[104px] shrink-0 snap-start text-left"
              >
                <Tile image={s.image} name={s.name} className="h-[104px] w-[104px]" />
                <p className="mt-2 line-clamp-2 text-[13px] leading-snug text-slate-800 dark:text-slate-200">{s.name}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {mostBooked.length > 0 && (
        <section>
          <RowHeader title="Most booked services" />
          <div className="-mx-5 flex items-start gap-3.5 overflow-x-auto px-5 pb-1 snap-x scroll-px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {mostBooked.map((s) => (
              <div key={s.name} className="w-[150px] shrink-0 snap-start">
                <button onClick={() => navigate(searchFor(s.name))} className="relative block w-full text-left">
                  <Tile image={s.image} name={s.name} className="h-[150px] w-[150px]" />
                  <span className="absolute bottom-0 right-0 rounded-tl-xl rounded-br-xl border border-slate-200 bg-white px-4 py-1.5 text-[13px] font-semibold text-violet-700 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-violet-300">
                    Book
                  </span>
                </button>
                <button onClick={() => navigate(searchFor(s.name))} className="mt-2 block w-full text-left">
                  <p className="line-clamp-2 text-[14px] font-semibold leading-snug text-slate-900 dark:text-white">{s.name}</p>
                  <p className="mt-1 flex items-center gap-1 text-[12px] text-slate-500 dark:text-slate-400">
                    {s.rating ? (
                      <>
                        <Star className="h-3 w-3 fill-slate-700 text-slate-700 dark:fill-slate-300 dark:text-slate-300" />
                        <span>{s.rating.toFixed(1)} ({s.ratingCount})</span>
                      </>
                    ) : (
                      <span>{s.bookings} {s.bookings === 1 ? "booking" : "bookings"}</span>
                    )}
                    {s.duration && <span>· {s.duration}</span>}
                  </p>
                  <p className="mt-1.5 text-[12px] text-slate-500 dark:text-slate-400">Starts at</p>
                  <p className="text-[15px] font-semibold text-slate-900 dark:text-white">₹{s.startingPrice.toLocaleString("en-IN")}</p>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default HomeServiceRows;
