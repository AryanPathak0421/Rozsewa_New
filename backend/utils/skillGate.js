/**
 * Which Skill Sessions a Sewak still has to pass for a booking.
 *
 * The Sewak's own screens say a service goes live only after its session, so
 * jobs for it are neither shown to nor accepted from someone without it.
 */
const Category = require('../models/Category');

const key = (v) => String(v || '').trim().toLowerCase();

// "Deep Clean (Standard Service), Sofa Clean (Standard Rate)": the Sewak
// services page says Rate, the shop page Service.
const namesIn = (booking) => String(booking.serviceName || '').split(', ')
    .map(n => key(n.replace(/\s*\((Standard Service|Standard Rate|Combo Offer)\)\s*$/i, '')));

const gatedServices = async (categoryId) => {
    if (!categoryId) return [];
    const category = await Category.findById(categoryId).select('services').lean();
    return (category?.services || []).filter(s => s.skillSessionRequired && s.skillSessionActive !== false);
};

/** `gated` is what gatedServices() returned for the provider's category. */
const missingSessions = (provider, booking, gated) => {
    if (provider.providerCategory !== 'sewak' || !gated.length) return [];
    const categoryId = String(provider.vendorType?._id || provider.vendorType || '');
    const passed = new Set((provider.skillCertifications || [])
        .filter(c => String(c.categoryId) === categoryId).map(c => c.serviceKey));
    const names = namesIn(booking);
    return gated
        .filter(s => (String(s._id) === String(booking.serviceId) || names.includes(key(s.name))) && !passed.has(key(s.name)))
        .map(s => s.name);
};

module.exports = { gatedServices, missingSessions, namesIn };
