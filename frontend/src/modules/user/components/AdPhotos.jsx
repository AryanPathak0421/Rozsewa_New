import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle, Image as ImageIcon, Loader2, RotateCcw, X } from "lucide-react";
import API from "@/lib/api";
import LivePhotoCapture from "@/components/LivePhotoCapture";

const MIN = 2;
const MAX = 10;

/** Why the ad cannot be paid for yet, or "" when its photos are ready. */
export const photosProblem = (photos) => {
  if (photos.some((p) => p.busy)) return "Your photos are still uploading. Please wait a moment.";
  if (photos.some((p) => !p.url)) return "Some photos were not uploaded. Try them again or remove them.";
  if (photos.length < MIN) return `Please add at least ${MIN} photos.`;
  return "";
};

// What is uploaded is kept for an hour: opening the gallery can make a phone
// short of memory restart the page, which emptied the form.
const KEEP_MS = 60 * 60 * 1000;
const PICKING = "rozsewa_ad_picking";
const keyOf = (owner) => `rozsewa_ad_photos_${owner || "guest"}`;
export const readAdPhotos = (owner) => {
  try {
    const { at, urls } = JSON.parse(localStorage.getItem(keyOf(owner)));
    return Date.now() - at < KEEP_MS ? urls.map((url) => ({ id: url, url })) : [];
  } catch {
    return [];
  }
};
export const forgetAdPhotos = (owner) => localStorage.removeItem(keyOf(owner));
const keepAdPhotos = (owner, photos) => {
  const urls = photos.filter((p) => p.url).map((p) => p.url);
  try {
    if (urls.length) localStorage.setItem(keyOf(owner), JSON.stringify({ at: Date.now(), urls }));
    else forgetAdPhotos(owner);
  } catch { /* storage full or blocked: the photos are still on screen */ }
};
const setPicking = (on) => {
  try { if (on) localStorage.setItem(PICKING, String(Date.now())); else localStorage.removeItem(PICKING); } catch { /* as above */ }
};

const tile = "flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800";

/**
 * The photos of a Bazaar ad.
 *
 * Each is made smaller and uploaded as soon as it is chosen. They used to be
 * sent full size only on "Pay & Post", so big phone photos failed at the very
 * end, with no reason given.
 */
const AdPhotos = ({ owner, photos, setPhotos, disabled }) => {
  const fileRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [note, setNote] = useState("");
  const picking = useRef(false);

  useEffect(() => keepAdPhotos(owner, photos), [owner, photos]);

  // Whatever happens to a chosen photo is said: nothing on screen looks like
  // the button does not work.
  useEffect(() => {
    if (Date.now() - Number(localStorage.getItem(PICKING) || 0) < 10 * 60 * 1000) {
      setNote("Your phone restarted the page while you were choosing a photo. Close other apps and choose it again, or use Camera.");
    }
    setPicking(false);
    let timer;
    const back = () => {
      if (!picking.current || document.visibilityState === "hidden") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!picking.current) return;
        picking.current = false;
        setPicking(false);
        setNote("No photo came back from the gallery. Choose it again, or use Camera.");
      }, 3000);
    };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(timer);
      setPicking(false);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  const openGallery = () => {
    setNote("");
    picking.current = true;
    setPicking(true);
    fileRef.current?.click();
  };

  const change = (id, to) => setPhotos((all) => all.map((p) => (p.id === id ? { ...p, ...to } : p)));

  const upload = async (photo) => {
    change(photo.id, { busy: true, error: "" });
    try {
      const { compressImage } = await import("@/lib/imageCompression");
      const body = new FormData();
      const small = await compressImage(photo.file, 1280, 1280, 0.75);
      // Only the small one is shown: a full-size phone photo takes hundreds of
      // MB to show, enough for the phone to restart the page.
      if (small !== photo.file && !photo.preview) {
        photo.preview = URL.createObjectURL(small);
        change(photo.id, { preview: photo.preview });
      }
      body.append("image", small);
      const { data } = await API.post("/upload", body);
      if (!data?.url) throw new Error("no link");
      // Most phones cannot show HEIC; the image host serves the same photo as JPG.
      change(photo.id, { busy: false, url: data.url.replace(/\.hei[cf]$/i, ".jpg") });
    } catch (err) {
      change(photo.id, { busy: false, error: err.response?.data?.message || "Check your internet and try again." });
    }
  };

  const add = async (list) => {
    const images = list.filter((f) => !f.type || f.type.startsWith("image/"));
    const taken = images.slice(0, MAX - photos.length).map((file) => ({
      id: Math.random().toString(36).slice(2), file, preview: "", busy: true, url: "", error: "",
    }));
    setNote(images.length < list.length ? "Only photos can be added." : taken.length < images.length ? `Only ${MAX} photos can be added.` : "");
    setPhotos((all) => [...all, ...taken]);
    // One after another: many big photos at once is too much for a phone.
    for (const photo of taken) await upload(photo);
  };

  const remove = (photo) => {
    if (photo.preview) URL.revokeObjectURL(photo.preview);
    setPhotos((all) => all.filter((p) => p.id !== photo.id));
  };

  const failed = photos.find((p) => p.error);
  const full = photos.length >= MAX;

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
      <p className="block text-sm font-semibold text-slate-800 dark:text-white mb-1">Add Photos</p>
      <p className="text-[11px] text-slate-500 mb-4 font-medium">Upload {MIN} to {MAX} photos of your item.</p>
      <div className="grid grid-cols-4 gap-2">
        {photos.map((p) => (
          <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl border border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
            {(p.url || p.preview) && <img src={p.url || p.preview} alt="" className="h-full w-full object-cover" />}
            {p.busy && <div className="absolute inset-0 flex items-center justify-center bg-black/40"><Loader2 className="h-5 w-5 animate-spin text-white" aria-label="Uploading" /></div>}
            {p.url && <CheckCircle className="absolute left-1 top-1 h-4 w-4 rounded-full bg-green-600 text-white" aria-label="Uploaded" />}
            {p.error && (
              <button type="button" onClick={() => upload(p)} aria-label="Try again" className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-red-700/70 text-[11px] font-medium text-white">
                <RotateCcw className="h-4 w-4" /> Try again
              </button>
            )}
            {!disabled && (
              <button type="button" onClick={() => remove(p)} aria-label="Remove photo" className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white">
                <X size={14} />
              </button>
            )}
          </div>
        ))}
        {!full && !disabled && (
          <>
            <button type="button" onClick={openGallery} className={tile}>
              <ImageIcon className="h-5 w-5 text-slate-400" />
              <span className="text-[9px] font-bold uppercase text-slate-500">Gallery</span>
            </button>
            <button type="button" onClick={() => setCameraOpen(true)} className={tile}>
              <Camera className="h-5 w-5 text-slate-400" />
              <span className="text-[9px] font-bold uppercase text-slate-500">Camera</span>
            </button>
          </>
        )}
      </div>
      {(failed || note) && (
        <p role="status" className="mt-3 text-[12.5px] text-red-600 dark:text-red-400">{failed ? `Photo not uploaded: ${failed.error}` : note}</p>
      )}
      <input
        ref={fileRef} type="file" accept="image/*" multiple className="hidden" aria-label="Choose photos"
        onChange={(e) => {
          picking.current = false;
          setPicking(false);
          const list = Array.from(e.target.files || []);
          e.target.value = ""; // so the same photo can be chosen again
          if (list.length) add(list);
        }}
      />
      <LivePhotoCapture open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(f) => add([f])} title="Take a photo of your item" facing="environment" hint="Show the item clearly." />
    </div>
  );
};

export default AdPhotos;
