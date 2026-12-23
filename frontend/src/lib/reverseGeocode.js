/**
 * The address at a map position: { address, city, state, pincode }, or null
 * when neither Google nor OpenStreetMap can name it.
 */
const fromGoogle = (lat, lng) =>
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
      const reply = new Geocoder().geocode({ location: { lat, lng } }, (results, status) => {
        done(status === "OK" && results?.[0] ? placeFromGoogle(results[0]) : null);
      });
      reply?.catch?.(() => done(null));
    } catch {
      done(null);
    }
  });

export const placeFromGoogle = (result) => {
  const get = (...types) =>
    result?.address_components?.find((c) => types.some((t) => c.types.includes(t)))?.long_name || "";
  return {
    address: result?.formatted_address || "",
    city: get("locality") || get("administrative_area_level_3") || get("administrative_area_level_2"),
    state: get("administrative_area_level_1"),
    pincode: (get("postal_code").match(/\d{6}/) || [""])[0],
  };
};

const fromOpenStreetMap = async (lat, lng) => {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, { signal: AbortSignal.timeout?.(8000) });
    const data = await response.json();
    const addr = data?.address;
    if (!addr) return null;
    return {
      address: data.display_name || "",
      city: addr.city || addr.town || addr.village || addr.county || "",
      state: addr.state || "",
      // The PIN comes with the address; kept to its 6 digits.
      pincode: (String(addr.postcode || "").match(/\d{6}/) || [""])[0],
    };
  } catch {
    return null;
  }
};

export const reverseGeocode = async (lat, lng) => (await fromGoogle(lat, lng)) || fromOpenStreetMap(lat, lng);
