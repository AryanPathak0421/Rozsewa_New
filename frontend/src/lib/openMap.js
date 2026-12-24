/**
 * Opens a place on the map.
 *
 * In a browser that is Google Maps in a new tab. Inside our phone apps Google
 * Maps tries to start its own app with an intent:// link, which the app's web
 * page cannot open ("Web page not available"), so there the map is shown on
 * our own screen instead (components/MapSheet).
 */
export const OPEN_MAP = "OPEN_MAP";

export const isInApp = () => {
  if (window.flutter_inappwebview) return true;
  const ua = navigator.userAgent;
  return /; wv\)/.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua));
};

/** `place` is an address, or { lat, lng }. */
export const placeText = (place) => (typeof place === "string" ? place : `${place.lat},${place.lng}`);

export const mapUrl = (place, { directions = false } = {}) =>
  `https://www.google.com/maps/${directions ? "dir/?api=1&destination=" : "search/?api=1&query="}${encodeURIComponent(placeText(place))}`;

export const openMap = (place, options) => {
  if (isInApp()) window.dispatchEvent(new CustomEvent(OPEN_MAP, { detail: { place, ...options } }));
  else window.open(mapUrl(place, options), "_blank", "noopener");
};

/** Props for a link to a place. */
export const mapLink = (place, options) => ({
  href: mapUrl(place, options),
  target: "_blank",
  rel: "noopener noreferrer",
  onClick: (e) => {
    if (!isInApp()) return;
    e.preventDefault();
    openMap(place, options);
  },
});
