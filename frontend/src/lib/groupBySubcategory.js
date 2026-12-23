/**
 * Services under their subcategory, in the order they first appear. Those with
 * none go last. When no service has one there is a single group with no name,
 * so the list looks as it did without headings.
 */
export const groupBySubcategory = (services = []) => {
  const groups = new Map();
  for (const s of services) {
    const name = String(s?.subcategory || "").trim();
    const key = name.toLowerCase();
    if (!groups.has(key)) groups.set(key, { key: key || "other", name, items: [] });
    groups.get(key).items.push(s);
  }
  const named = [...groups.values()].filter((g) => g.name);
  const rest = groups.get("");
  return rest ? [...named, { ...rest, name: named.length ? "Other services" : "" }] : named;
};
