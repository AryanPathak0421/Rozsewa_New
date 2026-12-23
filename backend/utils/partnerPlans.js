/** The plans a partner can buy, and what each one really does to their commission. */
const SubscriptionPlan = require('../models/SubscriptionPlan');

const isId = (v) => /^[a-f\d]{24}$/i.test(String(v || ''));

/** Active plans for this partner's category and type, in admin's order. */
const plansFor = async (provider) => {
    let categoryId = provider.vendorType?._id || provider.vendorType || null;
    if (categoryId && !isId(categoryId)) {
        const Category = require('../models/Category');
        const name = String(categoryId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        categoryId = (await Category.findOne({ name: new RegExp(`^${name}$`, 'i') }).select('_id').lean())?._id || null;
    }
    // `null` also matches a plan where the field was never set.
    return SubscriptionPlan.find({
        status: 'active',
        category: { $in: categoryId ? [null, categoryId] : [null] },
        providerCategory: { $in: [null, 'all', provider.providerCategory || 'partner'] }
    }).sort({ displayOrder: 1 });
};

/** The rate billing uses for a plan; null when the plan sets none. */
const planRate = (plan) => {
    const rate = plan?.commissionRate ?? plan?.offeredCommissionRate;
    return rate === undefined || rate === null || Number.isNaN(Number(rate)) ? null : Number(rate);
};

/** The cheapest plan that takes the commission below `fromRate`, or null. */
const reducedOffer = (plans, fromRate) => {
    const plan = plans
        .filter(p => p.isActive !== false && Number(p.price) > 0 && planRate(p) !== null && planRate(p) < Number(fromRate))
        .sort((a, b) => a.price - b.price)[0];
    return plan ? { planId: plan._id, name: plan.name, price: plan.price, planType: plan.planType, fromRate: Number(fromRate), toRate: planRate(plan) } : null;
};

module.exports = { plansFor, planRate, reducedOffer };
