const { Wallet } = require('../models/Wallet');
const Setting = require('../models/Setting');

/**
 * Has this partner reached the cash limit (their unpaid dues to the admin)?
 *
 * Same rule the dispatch loop and Accept already use, in one place: the limit
 * is the service's own if the admin set one, else the partner's category's,
 * else the global default, and the partner is over it once the wallet is at or
 * below minus that amount.
 */
const limitFor = (cfg, provider) => {
    let limit = Number(cfg.defaultLimit) || 1500;
    if (provider.vendorType) {
        // The signed-in partner carries the category with its name.
        const catId = String(provider.vendorType._id || provider.vendorType);
        const cat = cfg.categoryLimits?.find(c => c.categoryId === catId);
        if (cat) limit = Number(cat.limit);
    }
    return limit;
};

const cashLimitStatus = async (provider, serviceId) => {
    const [wallet, configSetting] = await Promise.all([
        Wallet.findOne({ providerId: provider._id }).select('balance').lean(),
        Setting.findOne({ key: 'cash_limits_config' }).lean()
    ]);
    const cfg = configSetting?.value || {};
    let limit = limitFor(cfg, provider);
    if (serviceId) {
        const srv = cfg.serviceLimits?.find(s => s.serviceId === String(serviceId));
        if (srv) limit = Number(srv.limit);
    }
    const balance = wallet?.balance || 0;
    return { over: balance <= -limit, balance, limit };
};

/** The ids, of these partners, who are at their limit: one query for all of them. */
const overCashLimit = async (providers) => {
    const owing = await Wallet.find({ providerId: { $in: providers.map(p => p._id) }, balance: { $lt: 0 } }).select('providerId balance').lean();
    if (!owing.length) return new Set();
    const cfg = (await Setting.findOne({ key: 'cash_limits_config' }).lean())?.value || {};
    const balance = new Map(owing.map(w => [String(w.providerId), w.balance]));
    return new Set(providers.filter(p => balance.get(String(p._id)) <= -limitFor(cfg, p)).map(p => String(p._id)));
};

module.exports = { cashLimitStatus, overCashLimit };
