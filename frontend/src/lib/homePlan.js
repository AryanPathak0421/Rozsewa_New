/**
 * The plan advertised on the partner home, or null when admin has none on sale.
 * `plans` are the active ones for this partner's category (the server filters
 * them); `reducedOffer` is the plan the server says really lowers this
 * partner's commission. That one goes first, then the category's own plans,
 * then the cheapest.
 */
export const pickHomePlan = (plans, reducedOffer) => {
  const onSale = (Array.isArray(plans) ? plans : []).filter((p) => p.isActive !== false && Number(p.price) > 0);
  const lowers = (p) => Boolean(reducedOffer) && String(p._id) === String(reducedOffer.planId);
  const [best] = [...onSale].sort((a, b) => lowers(b) - lowers(a) || Boolean(b.category) - Boolean(a.category) || a.price - b.price);
  return best ? { ...best, lowersCommission: lowers(best) } : null;
};
