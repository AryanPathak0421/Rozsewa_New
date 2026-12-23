/**
 * Category.services (what Sewak screens and registration list) holds no
 * subcategory; it is on admin's catalog row of the same service.
 */
const Service = require('../models/Service');

const key = (v) => String(v || '').trim().toLowerCase();

/** Returns (categoryId, service) => subcategory name, or ''. */
const subcategoryLookup = async (categoryIds) => {
    const rows = await Service.find({ providerId: null, categoryId: { $in: categoryIds }, subcategory: { $nin: [null, ''] } })
        .select('name categoryId subcategory').lean();
    const byId = new Map(); const byName = new Map();
    for (const r of rows) {
        byId.set(String(r._id), r.subcategory);
        byName.set(`${r.categoryId}|${key(r.name)}`, r.subcategory);
    }
    return (categoryId, service) => byId.get(String(service?._id)) || byName.get(`${categoryId}|${key(service?.name)}`) || '';
};

module.exports = { subcategoryLookup };
