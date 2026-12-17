/**
 * The checkout basket for booking the same work again, at today's prices.
 * Null when the partner no longer offers every service that was booked.
 */
export const rebookCheckout = ({ booking, provider, services = [], combos = [] }) => {
  const offered = [
    ...services.map((s) => ({ id: s._id, name: `${s.name} (Standard Service)`, price: s.price, duration: s.duration || "30 min", expressPrice: 0, serviceType: s.serviceType })),
    ...combos.map((c) => ({ id: c._id, name: `${c.name} (Combo Offer)`, price: c.price, duration: "Varries", expressPrice: 0, serviceType: c.serviceType })),
  ];
  // A booking keeps only its first service's id; the rest are in its name.
  const items = [];
  let left = `, ${booking.serviceName || ""}`;
  for (const o of [...offered].sort((a, b) => b.name.length - a.name.length)) {
    const at = `${left}, `.indexOf(`, ${o.name}, `);
    if (at === -1) continue;
    left = left.slice(0, at) + left.slice(at + 2 + o.name.length);
    items.push(o);
  }
  if (left || !items.length) {
    const only = offered.find((o) => String(o.id) === String(booking.serviceId));
    // Renamed since: the id still says which service it was.
    if (!only || (booking.serviceName || "").includes("), ")) return null;
    items.splice(0, items.length, only);
  }
  const order = booking.serviceName || "";
  items.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  const basket = items.map((i) => ({ ...i, qty: 1 }));
  return {
    providerId: provider._id,
    serviceId: basket[0].id,
    shopName: provider.shopName || provider.ownerName || provider.name,
    category: provider.vendorType?.name || "General",
    requiredProviderCategory: provider.providerCategory || "partner",
    items: basket,
    expressPrice: 0,
    total: basket.reduce((sum, i) => sum + (i.price || 0), 0),
  };
};
