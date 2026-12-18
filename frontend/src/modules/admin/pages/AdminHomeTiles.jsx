import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Upload, Loader2, Save, Trash2, ShoppingBag, Zap, Gift, Recycle, Link2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import API from "@/lib/api";
import HomeTileMedia from "@/components/HomeTileMedia";

// The four quick tiles on the customer home page. Labels match what the
// customer sees there.
const TILES = {
  bazaar: { title: "RozSewa Bazaar", sub: "Buy & sell nearby", Icon: ShoppingBag, tint: "text-teal-600" },
  insta: { title: "Insta Work", sub: "Book by the hour", Icon: Zap, tint: "text-amber-500" },
  refer: { title: "Refer & Earn", sub: "Earn RozSewa Coins", Icon: Gift, tint: "text-fuchsia-600" },
  scrap: { title: "Sell Scrap", sub: "Get instant pickup", Icon: Recycle, tint: "text-blue-600" },
};
const MAX_SIZE = 10 * 1024 * 1024;
const MEDIA_TYPES = [
  { id: "image", label: "Image" },
  { id: "gif", label: "GIF" },
  { id: "video", label: "Video" },
];

// A pasted link's type from its file ending; null when it can't tell.
const typeFromUrl = (url) => {
  const path = String(url || "").split(/[?#]/)[0].toLowerCase();
  if (path.endsWith(".gif")) return "gif";
  if (/\.(mp4|webm|mov|m4v)$/.test(path)) return "video";
  if (/\.(jpe?g|png|webp|avif)$/.test(path)) return "image";
  return null;
};

const TileEditor = ({ tile, onSaved }) => {
  const { toast } = useToast();
  const meta = TILES[tile.key];
  const [form, setForm] = useState({ mediaType: tile.mediaType, mediaUrl: tile.mediaUrl, isActive: tile.isActive });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);
  const dirty = form.mediaType !== tile.mediaType || form.mediaUrl !== tile.mediaUrl || form.isActive !== tile.isActive;

  const save = async (next = form) => {
    setSaving(true);
    try {
      const { data } = await API.put(`/admin/home-tiles/${tile.key}`, next);
      onSaved(data);
      setForm({ mediaType: data.mediaType, mediaUrl: data.mediaUrl, isActive: data.isActive });
      toast({ title: `${meta.title} saved` });
    } catch (err) {
      toast({ title: "Could not save", description: err.response?.data?.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_SIZE) {
      toast({ title: "File too large", description: "Please choose a file under 10MB.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("media", file);
      const { data } = await API.post("/admin/home-tiles/upload", body, { headers: { "Content-Type": "multipart/form-data" } });
      setForm((f) => ({ ...f, mediaUrl: data.url, mediaType: data.mediaType }));
      toast({ title: "Uploaded", description: "Press Save to put it on the home page." });
    } catch (err) {
      toast({ title: "Upload failed", description: err.response?.data?.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-gray-900">{meta.title}</h3>
          <p className="text-[12px] text-gray-500">{tile.updatedAt ? `Last saved ${new Date(tile.updatedAt).toLocaleString("en-IN")}` : "No media yet"}</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-gray-700">
          <input type="checkbox" className="h-4 w-4 accent-blue-600" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />
          Show on home
        </label>
      </div>

      {/* Live preview — the same tile the customer sees */}
      <div className="mt-3 max-w-[260px]">
        <p className="mb-1.5 text-[11px] font-medium text-gray-400">Preview</p>
        <div className="relative min-h-[96px] overflow-hidden rounded-[20px] border border-gray-100 bg-gray-50">
          {form.mediaUrl && form.isActive ? (
            <HomeTileMedia mediaType={form.mediaType} mediaUrl={form.mediaUrl} title={meta.title} sub={meta.sub} />
          ) : (
            <div className="flex items-start gap-3 p-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm"><meta.Icon className={`h-6 w-6 ${meta.tint}`} /></div>
              <div>
                <p className="text-[14px] font-semibold text-gray-900">{meta.title}</p>
                <p className="text-[11px] text-gray-500">{meta.sub}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" className="hidden" onChange={onFile} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-[13px] font-semibold text-white disabled:opacity-60">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload image / GIF / video
        </button>
        <span className="text-[12px] text-gray-400">Up to 10MB</span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="url"
            value={form.mediaUrl}
            onChange={(e) => {
              const mediaUrl = e.target.value;
              const guessed = typeFromUrl(mediaUrl);
              setForm((f) => ({ ...f, mediaUrl, mediaType: guessed || f.mediaType }));
            }}
            placeholder="…or paste a https:// link"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-3 text-[13px] focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex rounded-xl bg-gray-100 p-1">
          {MEDIA_TYPES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setForm((f) => ({ ...f, mediaType: m.id }))}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold ${form.mediaType === m.id ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button type="button" onClick={() => save()} disabled={!dirty || saving} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-[13px] font-semibold text-white disabled:opacity-50">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
        </button>
        {tile.mediaUrl && (
          <button type="button" onClick={() => save({ ...form, mediaUrl: "" })} disabled={saving} className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-rose-600 hover:bg-rose-50">
            <Trash2 className="h-4 w-4" /> Remove media
          </button>
        )}
      </div>
    </div>
  );
};

const AdminHomeTiles = () => {
  const { setTitle } = useOutletContext();
  const { toast } = useToast();
  const [tiles, setTiles] = useState(null);

  useEffect(() => {
    setTitle("Home Tiles Media");
    API.get("/admin/home-tiles")
      .then(({ data }) => setTiles(data))
      .catch(() => {
        setTiles([]);
        toast({ title: "Could not load home tiles", variant: "destructive" });
      });
  }, [setTitle, toast]);

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-gray-500">
        Put an image, GIF or short video on the quick tiles of the customer home page. A tile with no media, or switched off, shows its plain icon card.
      </p>
      {!tiles ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {tiles.map((t) => (
            <TileEditor key={t.key} tile={t} onSaved={(saved) => setTiles((all) => all.map((x) => (x.key === saved.key ? saved : x)))} />
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminHomeTiles;
