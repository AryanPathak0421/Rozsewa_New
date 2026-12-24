import { useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, Loader2, User } from "lucide-react";
import API from "@/lib/api";
import LivePhotoCapture from "@/components/LivePhotoCapture";

const buttonClass = "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800";

/**
 * The customer's profile photo: from the gallery or the camera.
 *
 * It is saved as soon as it is chosen. It used to wait for "Save changes"
 * while already showing the new photo, so closing the sheet lost it. The
 * camera opens inside the page, for phones whose gallery does not open here.
 */
const ProfilePhoto = ({ avatar, onSaved }) => {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null); // { text, bad }
  const [cameraOpen, setCameraOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const fileRef = useRef(null);
  useEffect(() => setBroken(false), [avatar]);

  const save = async (file) => {
    if (!file || busy) return;
    if (file.type && !file.type.startsWith("image/")) {
      setNote({ text: "Please choose a photo.", bad: true });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const { compressImage } = await import("@/lib/imageCompression");
      const body = new FormData();
      body.append("image", await compressImage(file, 800, 800, 0.7));
      const { data } = await API.post("/upload", body, { headers: { "Content-Type": "multipart/form-data" } });
      // Most phones cannot show HEIC; the image host serves the same photo as JPG.
      const url = data.url.replace(/\.hei[cf]$/i, ".jpg");
      await API.put("/auth/profile", { avatar: url });
      onSaved(url);
      setNote({ text: "Photo saved" });
    } catch (err) {
      setNote({ text: err.response?.data?.message || "Photo not saved. Check your internet and try again.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  const shown = avatar && !broken && !avatar.startsWith("blob:");

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-950">
      <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        {busy ? (
          <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-blue-600" /></div>
        ) : shown ? (
          <img src={avatar} onError={() => setBroken(true)} className="h-full w-full object-cover" alt="Your profile" />
        ) : (
          <User className="h-full w-full p-4 text-slate-400" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-semibold text-slate-900 dark:text-white">Profile photo</p>
        <p role="status" className={`text-[12.5px] ${note?.bad ? "text-red-600 dark:text-red-400" : note ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"}`}>
          {busy ? "Saving your photo..." : note?.text || "Saved as soon as you choose it"}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={`${buttonClass} disabled:opacity-60`}>
            <ImageIcon className="h-3.5 w-3.5" /> Gallery
          </button>
          <button type="button" disabled={busy} onClick={() => setCameraOpen(true)} className={`${buttonClass} disabled:opacity-60`}>
            <Camera className="h-3.5 w-3.5" /> Camera
          </button>
        </div>
        <input
          ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Choose a profile photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so the same photo can be chosen again after a failure
            save(file);
          }}
        />
        <LivePhotoCapture open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={save} title="Take your profile photo" hint="Look at the camera." />
      </div>
    </div>
  );
};

export default ProfilePhoto;
