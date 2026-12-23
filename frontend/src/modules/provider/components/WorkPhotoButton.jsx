import { useState } from "react";
import { Camera } from "lucide-react";
import LivePhotoCapture from "@/components/LivePhotoCapture";

/**
 * The before / after photo of a job. It opens the back camera and nothing
 * else: a photo from the gallery would not show the work was done just now.
 */
const WorkPhotoButton = ({ photo, uploading, onPhoto, label }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={uploading}
        data-work-photo
        className="relative flex h-24 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border-2 border-dashed border-border bg-muted/50 transition-colors hover:bg-muted disabled:opacity-50"
      >
        {photo ? (
          <>
            <img src={photo} alt="" className="h-full w-full object-cover" />
            <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-2 py-1 text-[12px] font-medium text-white">{uploading ? "Uploading..." : "Take again"}</span>
          </>
        ) : (
          <>
            <Camera className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <span className="text-[12.5px] text-muted-foreground">{uploading ? "Uploading..." : label}</span>
          </>
        )}
      </button>
      <LivePhotoCapture open={open} onClose={() => setOpen(false)} onCapture={onPhoto} title={label} facing="environment" />
    </>
  );
};

export default WorkPhotoButton;
