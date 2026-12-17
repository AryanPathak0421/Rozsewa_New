/**
 * The map position of a typed address, as [lng, lat], or null when it cannot
 * be found. Never a guess: a wrong position sends the job to another city.
 */
const TOO_WIDE = ["country", "administrative_area_level_1"];

export const geocodeAddress = ({ houseNo, street, area, city, state, pincode } = {}) =>
  new Promise((resolve) => {
    const Geocoder = window.google?.maps?.Geocoder;
    if (!Geocoder) {
      resolve(null);
      return;
    }
    // The map service may never answer (offline, blocked key).
    const giveUp = setTimeout(() => resolve(null), 8000);
    const done = (value) => { clearTimeout(giveUp); resolve(value); };
    try {
      const reply = new Geocoder().geocode(
        {
          address: [houseNo, street, area, city, state, pincode].filter(Boolean).join(", "),
          componentRestrictions: { country: "IN" },
        },
        (results, status) => {
          const hit = status === "OK" ? results?.[0] : null;
          if (!hit || (hit.types || []).some((t) => TOO_WIDE.includes(t))) {
            done(null);
            return;
          }
          done([hit.geometry.location.lng(), hit.geometry.location.lat()]);
        },
      );
      reply?.catch?.(() => done(null));
    } catch {
      done(null);
    }
  });
