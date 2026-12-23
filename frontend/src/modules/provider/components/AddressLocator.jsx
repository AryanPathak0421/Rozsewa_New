import { useRef, useState } from "react";
import { Autocomplete, GoogleMap, MarkerF, useJsApiLoader } from "@react-google-maps/api";
import { Crosshair, Loader2 } from "lucide-react";
import { placeFromGoogle, reverseGeocode } from "@/lib/reverseGeocode";

// Same loader options as everywhere else in the app, so the one script tag is shared.
const libraries = ["places"];
const mapStyle = { width: "100%", height: "200px", borderRadius: "12px" };

/**
 * Finds a partner's address while they register: from the phone's location, by
 * search, or by moving the pin. `coords` is [lng, lat], [0, 0] when not set.
 * `onPlace` gets { coords, address, city, state, pincode }; when the spot has
 * no known address only `coords` is given, so nothing typed is wiped.
 */
const AddressLocator = ({ coords, onPlace }) => {
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries,
  });
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const search = useRef(null);
  const latest = useRef(0);

  const [lng, lat] = coords || [0, 0];
  const hasPin = !!(lat || lng);

  const setPoint = async (la, ln) => {
    const turn = ++latest.current;
    setError("");
    const place = await reverseGeocode(la, ln);
    if (turn !== latest.current) return; // the pin has moved again since
    onPlace({ coords: [ln, la], ...(place || {}) });
    if (!place) setError("We have your location but not its address. Please type the address below.");
  };

  const locate = () => {
    setError("");
    if (!navigator.geolocation) {
      setError("This phone can't share its location. Search for your address or type it below.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await setPoint(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setError(err?.code === 1
          ? "Location is blocked. Allow it for this site, or search for your address."
          : "Could not get your location. Turn on GPS and try again, or search for your address.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const onSearch = () => {
    const place = search.current?.getPlace();
    const at = place?.geometry?.location;
    if (!at) return;
    latest.current += 1;
    setError("");
    onPlace({ coords: [at.lng(), at.lat()], ...placeFromGoogle(place) });
  };

  return (
    <div className="space-y-3" data-address-locator>
      <button type="button" disabled={locating} onClick={locate}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 text-[13px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60">
        {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
        {locating ? "Finding your location…" : "Auto-locate my address"}
      </button>

      {isLoaded && (
        <Autocomplete onLoad={(a) => { search.current = a; }} onPlaceChanged={onSearch}
          options={{ componentRestrictions: { country: "in" }, fields: ["geometry", "address_components", "formatted_address"] }}>
          {/* Enter picks a suggestion; it must not send the whole form. */}
          <input type="text" placeholder="Or search your area or shop" onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-[13px] font-medium text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:bg-white" />
        </Autocomplete>
      )}

      {isLoaded && hasPin && (
        <div data-address-map>
          <GoogleMap mapContainerStyle={mapStyle} center={{ lat, lng }} zoom={16}
            options={{ disableDefaultUI: true, zoomControl: true, clickableIcons: false }}
            onClick={(e) => setPoint(e.latLng.lat(), e.latLng.lng())}>
            <MarkerF position={{ lat, lng }} draggable onDragEnd={(e) => setPoint(e.latLng.lat(), e.latLng.lng())} />
          </GoogleMap>
          <p className="mt-1.5 px-1 text-[12px] text-slate-500">Move the pin to your exact door. The address below changes with it.</p>
        </div>
      )}

      {error && <p role="alert" className="px-1 text-[12.5px] font-medium text-rose-600">{error}</p>}
    </div>
  );
};

export default AddressLocator;
