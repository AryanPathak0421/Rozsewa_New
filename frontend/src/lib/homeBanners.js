/**
 * The admin's banners at the top of the home page. They take a moment to
 * arrive, so the last ones seen are kept on the phone and shown at once.
 */
const KEY = "rozsewa_home_banners";

export const readHomeBanners = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

export const saveHomeBanners = (banners) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(banners));
  } catch {
    // Storage full or off: they are simply fetched again next time.
  }
};

/** The stock pictures are only for when the admin has no banner, not for while it loads. */
export const pickTopBanners = (banners, loaded, stock) => (banners.length > 0 ? banners : loaded ? stock : []);
