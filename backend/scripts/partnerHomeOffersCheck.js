/**
 * The partner home: only a plan that exists is advertised (it used to say
 * "₹999/yr" and "5%" with no plan at all), the zero-commission benefit is
 * named and counts admin's own number of free jobs, and the combo form can
 * search services.
 *
 *   node scripts/partnerHomeOffersCheck.js      (no database needed)
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = (p) => fs.readFileSync(path.join(__dirname, '../../frontend/src/modules/provider', p), 'utf8').replace(/\r/g, '');
const chain = (v) => { const q = { sort: () => q, lean: async () => v, session: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) }; return q; };
const rules = { freeTrialEnabled: true, freeServiceCount: 5, applyTo: 'all', selectedCategories: [] };
require('../models/PartnerProgram').findOne = () => chain(rules);
require('../models/Setting').findOne = () => chain(null);
require('../models/CommissionSlab').find = () => chain([]);
require('../models/CommissionSlab').findOne = () => chain(null);
require('../models/SubscriptionPlan').find = () => chain([]);
const Provider = require('../models/Provider');
const { getCommissionPreview } = require('../controllers/v2CommissionController');
const preview = (freeTrial) => new Promise((resolve) => {
    Provider.findById = () => ({ populate: async () => new Provider({ freeTrial }) });
    const res = { status() { return this; }, json: resolve };
    getCommissionPreview({ query: {}, user: { _id: 'p' } }, res);
});
let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
(async () => {
    await check("free jobs follow admin's number, not a fixed 3", async () => {
        const p = await preview({ usedServices: 1, extraFreeServices: 2 });
        assert.strictEqual(p.appliedSource, 'FREE_TRIAL', JSON.stringify(p));
        assert.strictEqual(p.currentCommissionPercentage, 0);
        assert.strictEqual(p.totalFreeServices, 7);
        assert.strictEqual(p.remainingFreeServices, 6);
    });
    await check('no made-up plan price on the home page', async () => {
        const page = src('pages/ProviderDashboard.jsx');
        assert.ok(!/\|\| 999/.test(page), 'no ₹999 fallback');
        assert.ok(!/offeredCommissionRate \|\| 5/.test(page), 'no 5% fallback');
        assert.ok(/!isSubscribed && homePlan &&/.test(page));
    });
    await check('the zero-commission benefit is named, and a failed load can be retried', async () => {
        const card = src('components/CommissionOverviewCard.jsx');
        assert.ok(/Zero commission/.test(card));
        assert.ok(!/FREE_JOBS = 3/.test(card) && !/ of 3`/.test(card));
        assert.ok(card.includes(String.raw`/^\s*([\d.]+)`), 'the slab range is read');
        assert.ok(/commissionFailed/.test(src('pages/ProviderDashboard.jsx')));
    });
    await check('services can be searched while making a combo', async () => {
        const page = src('pages/ProviderServices.jsx');
        assert.ok(/data-combo-search/.test(page) && /matchesComboSearch/.test(page));
    });
    console.log(`\n${passed} checks passed`);
    process.exit(0);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
