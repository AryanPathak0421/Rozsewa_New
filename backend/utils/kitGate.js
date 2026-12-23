/**
 * Which starter kit a Sewak still needs for a service.
 *
 * A kit item that lists services (StarterKitItem.services) opens them: a Sewak
 * offers a listed service only once a trainer or admin has seen a kit for it
 * (ticked on their TrainingRecord). A service no kit lists is open to all.
 *
 * Sewaks already live when this began keep everything they offer; it applies
 * to everyone who completes training from then on (Provider.kitRule).
 */
const Category = require('../models/Category');
const StarterKitItem = require('../models/StarterKitItem');
const TrainingRecord = require('../models/TrainingRecord');
const { namesIn } = require('./skillGate');

const key = (v) => String(v || '').trim().toLowerCase();

const underKitRule = (provider) => provider?.providerCategory === 'sewak'
    && (!!provider.kitRule || (!!provider.status && provider.status !== 'verified'));

/** The category's services that need a kit: [{ id, name, kits: [{ _id, name }] }], and its combos. */
const kitServices = async (categoryId) => {
    const none = { services: [], combos: [] };
    if (!categoryId) return none;
    const kits = await StarterKitItem.find({ categoryId, isActive: true, 'services.0': { $exists: true } }).select('name services').lean();
    if (!kits.length) return none;
    const category = await Category.findById(categoryId).select('services combos').lean();
    const services = (category?.services || [])
        .map(s => ({ id: String(s._id), name: s.name, kits: kits.filter(k => k.services.some(n => key(n) === key(s.name))).map(k => ({ _id: k._id, name: k.name })) }))
        .filter(s => s.kits.length);
    return { services, combos: (category?.combos || []).map(c => ({ id: String(c._id), name: c.name, services: c.services || [] })) };
};

/** Map of sewakId → Set of kit item ids a trainer or admin has seen. */
const approvedKits = async (sewakIds) => {
    const records = await TrainingRecord.find({ sewakId: { $in: sewakIds } }).select('sewakId itemVerifications.itemId itemVerifications.verified').lean();
    return new Map(records.map(r => [String(r.sewakId), new Set((r.itemVerifications || []).filter(i => i.verified).map(i => String(i.itemId)))]));
};

/** Of these service names, the ones still waiting for a kit: [{ service, kit, kitId }]. */
const lockedServices = (provider, names, gated, approved = new Set()) => {
    if (!gated.services.length || !underKitRule(provider)) return [];
    const wanted = new Set(names.map(key));
    return gated.services
        .filter(s => wanted.has(key(s.name)) && !s.kits.some(k => approved.has(String(k._id))))
        .map(s => ({ service: s.name, kit: s.kits.map(k => k.name).join(' or '), kitId: s.kits[0]._id }));
};

/** Names of the kits this Sewak still needs for a booking. */
const missingKits = (provider, booking, gated, approved) => {
    if (!gated.services.length || !underKitRule(provider)) return [];
    const names = namesIn(booking);
    const id = String(booking.serviceId || '');
    const inCombos = gated.combos.filter(c => c.id === id || names.includes(key(c.name))).flatMap(c => c.services);
    const byId = gated.services.filter(s => s.id === id).map(s => s.name);
    return [...new Set(lockedServices(provider, [...names, ...inCombos, ...byId], gated, approved).map(l => l.kit))];
};

module.exports = { underKitRule, kitServices, approvedKits, lockedServices, missingKits };
