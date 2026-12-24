const Booking = require('../models/Booking');
const InstaJob = require('../models/InstaJob');
const User = require('../models/User');
const Provider = require('../models/Provider');
const EarningsAnalyticsService = require('./EarningsAnalyticsService');

/**
 * The graphs on the admin dashboard.
 *
 * Sales follow the Earnings page's own rules (completed work whose bill is
 * paid, grossValue, finished Insta jobs, counted on the day of the booking),
 * so the two never tell different stories. Days are Indian days whatever zone the server runs in: a
 * booking at 1 AM belongs to that morning, not to the day before.
 */
const ZONE = 'Asia/Kolkata';
const IST_MS = 5.5 * 3600e3;
const DAY_MS = 86400e3;
const INSTA_DONE = ['PAYMENT_COMPLETED', 'CLOSED'];

/** Longer spans are drawn by the week, or the bars are too thin to read. */
const RANGES = { 7: 1, 30: 1, 84: 7 };
const TOP_CATEGORIES = 5;

const GROUPS = {
    completed: ['completed'],
    inProgress: ['confirmed', 'on_the_way', 'started'],
    pending: ['pending'],
    cancelled: ['cancelled']
};

const round = (n) => Math.round((n || 0) * 100) / 100;
const dayKey = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 10);
const label = (ms) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: ZONE });
const byDay = { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: ZONE } };

/**
 * @param {object} opts
 * @param {number} opts.days one of RANGES; anything else is 30
 * @param {ObjectId[]|null} opts.providerIds a team's partners, or null for the platform
 * @param {object} opts.partnerScope which partners count as "joined"
 */
const load = async ({ days, providerIds = null, partnerScope = {}, now = new Date() } = {}) => {
    const span = RANGES[days] ? Number(days) : 30;
    const step = RANGES[span];
    const today = Math.floor((now.getTime() + IST_MS) / DAY_MS) * DAY_MS - IST_MS;
    const end = today + DAY_MS;
    const start = end - span * DAY_MS;
    const before = start - span * DAY_MS;

    const within = (from, to) => ({ createdAt: { $gte: new Date(from), $lt: new Date(to) } });
    const work = providerIds ? { providerId: { $in: providerIds } } : {};
    const sale = { $and: [{ $eq: ['$status', 'completed'] }, EarningsAnalyticsService.moneyRuleExprs().sale] };
    const sales = { $cond: [sale, EarningsAnalyticsService.grossAggregationExpr(), 0] };
    const inGroup = (statuses) => ({ $sum: { $cond: [{ $in: ['$status', statuses] }, 1, 0] } });
    const counts = Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, inGroup(v)]));
    const insta = { ...work, status: { $in: INSTA_DONE } };
    const customer = { role: 'customer' };

    const [rows, instaRows, categories, partners, customers, was, instaWas, partnersWas, customersWas] = await Promise.all([
        Booking.aggregate([
            { $match: { ...work, ...within(start, end) } },
            { $group: { _id: byDay, sales: { $sum: sales }, bookings: { $sum: 1 }, ...counts } }
        ]),
        InstaJob.aggregate([
            { $match: { ...insta, ...within(start, end) } },
            { $group: { _id: byDay, sales: { $sum: { $ifNull: ['$finalAmount', 0] } } } }
        ]),
        Booking.aggregate([
            { $match: { ...work, ...within(start, end), status: 'completed' } },
            {
                $group: {
                    _id: { $ifNull: ['$commissionSnapshot.bookingCategorySnapshot.name', { $ifNull: ['$serviceName', 'Other'] }] },
                    sales: { $sum: sales }
                }
            }
        ]),
        Provider.aggregate([{ $match: { ...partnerScope, ...within(start, end) } }, { $group: { _id: byDay, n: { $sum: 1 } } }]),
        providerIds ? [] : User.aggregate([{ $match: { ...customer, ...within(start, end) } }, { $group: { _id: byDay, n: { $sum: 1 } } }]),
        Booking.aggregate([
            { $match: { ...work, ...within(before, start) } },
            { $group: { _id: null, sales: { $sum: sales }, bookings: { $sum: 1 } } }
        ]),
        InstaJob.aggregate([
            { $match: { ...insta, ...within(before, start) } },
            { $group: { _id: null, sales: { $sum: { $ifNull: ['$finalAmount', 0] } } } }
        ]),
        Provider.countDocuments({ ...partnerScope, ...within(before, start) }),
        providerIds ? 0 : User.countDocuments({ ...customer, ...within(before, start) })
    ]);

    const FIELDS = ['sales', 'bookings', ...Object.keys(GROUPS), 'partners', 'customers'];
    const blank = () => Object.fromEntries(FIELDS.map(f => [f, 0]));
    const series = [];
    const binOf = {};
    for (let i = 0; i < span; i += step) {
        const from = start + i * DAY_MS;
        const bin = { key: dayKey(from), date: label(from), ...blank() };
        if (step > 1) bin.until = label(from + (step - 1) * DAY_MS);
        for (let d = 0; d < step; d += 1) binOf[dayKey(from + d * DAY_MS)] = bin;
        series.push(bin);
    }
    const fill = (list, pick) => list.forEach(r => {
        Object.entries(pick(r)).forEach(([f, v]) => { binOf[r._id][f] += v; });
    });
    fill(rows, ({ _id, ...r }) => r);
    fill(instaRows, r => ({ sales: r.sales }));
    fill(partners, r => ({ partners: r.n }));
    fill(customers, r => ({ customers: r.n }));

    const totals = blank();
    series.forEach(b => FIELDS.forEach(f => { totals[f] += b[f]; }));
    series.forEach(b => { b.sales = round(b.sales); });
    totals.sales = round(totals.sales);

    return {
        days: span,
        weekly: step > 1,
        series,
        totals,
        previous: {
            sales: round((was[0]?.sales || 0) + (instaWas[0]?.sales || 0)),
            bookings: was[0]?.bookings || 0,
            partners: partnersWas,
            customers: customersWas
        },
        categories: topCategories(categories, instaRows)
    };
};

/** The biggest sellers by name, the rest as one line. */
const topCategories = (groups, instaRows) => {
    const insta = instaRows.reduce((sum, r) => sum + r.sales, 0);
    const sorted = [...groups.map(g => ({ name: g._id, sales: g.sales })), { name: 'Insta Work', sales: insta }]
        .filter(c => c.sales > 0 && c.name !== 'Other')
        .sort((a, b) => b.sales - a.sales);
    const top = sorted.slice(0, TOP_CATEGORIES);
    const rest = groups.reduce((sum, g) => sum + g.sales, insta) - top.reduce((sum, c) => sum + c.sales, 0);
    if (round(rest) > 0) top.push({ name: 'Other', sales: rest });
    return top.map(c => ({ ...c, sales: round(c.sales) }));
};

module.exports = { load };
