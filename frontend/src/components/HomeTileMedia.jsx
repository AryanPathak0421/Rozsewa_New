/**
 * A home quick-tile's admin media (image, GIF or short video) filling the
 * tile, with the tile's name over a soft shade so it stays readable on any
 * picture. The parent sets the size and must be `relative overflow-hidden`.
 */
const HomeTileMedia = ({ mediaType, mediaUrl, title, sub }) => (
  <div className="absolute inset-0">
    {mediaType === "video" ? (
      <video
        src={mediaUrl}
        className="h-full w-full object-cover"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
      />
    ) : (
      <img src={mediaUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
    )}
    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
    <div className="absolute inset-x-0 bottom-0 p-3">
      <p className="text-[14px] font-semibold leading-tight text-white drop-shadow">{title}</p>
      {sub && <p className="mt-0.5 text-[11px] text-white/85 drop-shadow">{sub}</p>}
    </div>
  </div>
);

export default HomeTileMedia;
