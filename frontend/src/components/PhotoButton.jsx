import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useScrollLock } from "@/lib/scrollLock";

const roundButton = "flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25";

const PhotoViewer = ({ photos, start, onClose }) => {
  const [at, setAt] = useState(start);
  const many = photos.length > 1;
  const move = (by) => setAt((n) => (n + by + photos.length) % photos.length);
  useScrollLock(true);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") setAt((n) => (n + 1) % photos.length);
      else if (e.key === "ArrowLeft") setAt((n) => (n - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, photos.length]);

  // On the page itself, so no popup or table it was opened from can cut it off.
  return createPortal(
    <div
      role="dialog" aria-modal="true" aria-label="Photo"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4"
      onClick={(e) => { e.stopPropagation(); onClose(); }}
    >
      <img src={photos[at]} alt={`Photo ${at + 1}`} onClick={(e) => e.stopPropagation()} className="max-h-[85vh] max-w-full rounded-xl object-contain" />
      <button type="button" autoFocus aria-label="Close photo" onClick={(e) => { e.stopPropagation(); onClose(); }} className={`${roundButton} absolute right-4 top-4`}>
        <X className="h-5 w-5" />
      </button>
      {many && (
        <>
          <button type="button" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); move(-1); }} className={`${roundButton} absolute left-4 top-1/2 -translate-y-1/2`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button type="button" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); move(1); }} className={`${roundButton} absolute right-4 top-1/2 -translate-y-1/2`}>
            <ChevronRight className="h-6 w-6" />
          </button>
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-sm text-white">{at + 1} / {photos.length}</span>
        </>
      )}
    </div>,
    document.body
  );
};

/** A small photo that opens large on a click, with the rest of its set beside it. */
const PhotoButton = ({ photos, index = 0, className = "" }) => {
  const [open, setOpen] = useState(false);
  if (!photos?.[index]) return null;
  return (
    <>
      <button type="button" aria-label={`Open photo ${index + 1}`} onClick={() => setOpen(true)} className={`shrink-0 cursor-zoom-in overflow-hidden ${className}`}>
        <img src={photos[index]} alt="" className="h-full w-full object-cover" />
      </button>
      {open && <PhotoViewer photos={photos} start={index} onClose={() => setOpen(false)} />}
    </>
  );
};

export default PhotoButton;
