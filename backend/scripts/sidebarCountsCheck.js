/**
 * The number beside each admin menu item: what is waiting there. Needs a
 * scratch replica set:
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/sidebarcounts?replicaSet=rs0 node scripts/sidebarCountsCheck.js
 */
const assert = require('assert');
const mongoose = require('mongoose');
const uri = process.env.TEST_DB_URI;
if (!uri || !/127\.0\.0\.1|localhost/.test(uri)) { console.error('Set TEST_DB_URI to a local scratch database.'); process.exit(1); }

const { getSidebarCounts, WAITING } = require('../controllers/sidebarCountsController');

let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
const ask = async (user = { role: 'superadmin' }, query = {}) => {
    const out = { code: 200 };
    await getSidebarCounts({ user, query }, { status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } });
    assert.strictEqual(out.code, 200, JSON.stringify(out.body));
    return out.body;
};
// Straight into the collections: only the fields the counts read matter here.
const made = [];
const put = async (model, row) => {
    const col = mongoose.model(model).collection;
    const { insertedId } = await col.insertOne({ createdAt: new Date(), ...row, zzTest: 'sidebar' });
    made.push([col, insertedId]);
    return insertedId;
};
const uniq = () => ({ mobile: `zz${new mongoose.Types.ObjectId()}`, vendorCode: `zz${new mongoose.Types.ObjectId()}` });

// path → a row that waits there, and the change that means it was dealt with
const CASES = {
    '/admin/bazaar': ['BazaarAd', { status: 'pending_review' }, { status: 'live' }],
    '/admin/bookings': ['Booking', { status: 'pending' }, { status: 'confirmed' }],
    '/admin/dispatch': ['Booking', { status: 'pending' }, { status: 'cancelled' }],
    '/admin/emergency': ['EmergencyAlert', { status: 'pending' }, { status: 'resolved' }],
    '/admin/leads': ['LeadDispute', { adminDecision: 'pending' }, { adminDecision: 'approved' }],
    '/admin/insta-work': ['InstaJob', { status: 'REQUESTED' }, { status: 'ACCEPTED' }],
    '/admin/withdrawals': ['Withdrawal', { status: 'pending' }, { status: 'approved' }],
    '/admin/reports': ['Complaint', { status: 'open' }, { status: 'resolved' }],
    '/admin/provider-reports': ['Booking', { status: 'completed', adminRequest: { status: 'pending' } }, { adminRequest: { status: 'resolved' } }],
    '/admin/user-feedback': ['AppFeedback', { status: 'new' }, { status: 'read' }],
    '/admin/support': ['SupportTicket', { status: 'open' }, { status: 'closed' }],
    '/admin/providers': ['Provider', { providerCategory: 'partner', status: 'pending', kycVerified: false }, { status: 'verified', kycVerified: true }],
    '/admin/verify-sewaks': ['Provider', { providerCategory: 'sewak', status: 'pending', kycSubmitted: true, kycVerified: false }, { kycVerified: true }],
    '/admin/service-requests': ['ServiceRequest', { status: 'pending' }, { status: 'approved' }],
    '/admin/benefit-policies': ['BenefitRequest', { status: 'pending' }, { status: 'approved' }],
    '/admin/sewak-enquiries': ['SewakEnquiry', { status: 'pending' }, { status: 'contacted' }],
    '/admin/verify-employees': ['Employee', { status: 'pending' }, { status: 'verified' }],
    '/admin/verify-combos': ['Combo', { status: 'pending' }, { status: 'approved' }],
    '/admin/skill-sessions': ['SkillSession', { status: 'pending' }, { status: 'scheduled' }],
    '/admin/training-records': ['TrainingRecord', { status: 'pending' }, { status: 'training_done' }],
    '/admin/kit-orders': ['KitOrder', { status: 'pending' }, { status: 'confirmed' }],
    '/admin/provider-banners': ['ProviderBanner', { status: 'Pending Approval' }, { status: 'Active' }],
};

(async () => {
    await mongoose.connect(uri, { autoIndex: false });
    try {
        await check('every section that has a queue is tested here', () => {
            assert.deepStrictEqual(Object.keys(WAITING).sort(), Object.keys(CASES).sort());
        });
        for (const [path, [model, row, done]] of Object.entries(CASES)) {
            await check(`${path}: one more when it arrives, one less when it is dealt with`, async () => {
                const before = (await ask()).counts[path];
                const id = await put(model, { ...(model === 'Provider' || model === 'Employee' ? uniq() : {}), ...row });
                assert.strictEqual((await ask()).counts[path], before + 1);
                await mongoose.model(model).collection.updateOne({ _id: id }, { $set: done });
                assert.strictEqual((await ask()).counts[path], before);
            });
        }
        await check('a lead no partner has taken yet counts too', async () => {
            const before = (await ask()).counts['/admin/leads'];
            await put('Lead', { status: 'available' });
            assert.strictEqual((await ask()).counts['/admin/leads'], before + 1);
        });
        await check('a rejected partner is not waiting until they send documents again', async () => {
            const before = (await ask()).counts['/admin/providers'];
            const id = await put('Provider', { ...uniq(), providerCategory: 'partner', status: 'rejected', kycSubmitted: false, kycVerified: false });
            assert.strictEqual((await ask()).counts['/admin/providers'], before);
            await mongoose.model('Provider').collection.updateOne({ _id: id }, { $set: { kycSubmitted: true } });
            assert.strictEqual((await ask()).counts['/admin/providers'], before + 1);
        });
        await check('Users and Subscriptions count what is new since the page was last opened', async () => {
            const first = await ask();
            assert.strictEqual(first.counts['/admin/users'], undefined, 'nothing to compare with yet');
            const since = { users: first.now, subscriptions: first.now };
            await new Promise((r) => setTimeout(r, 5));
            await put('User', { role: 'customer', ...uniq(), email: `${new mongoose.Types.ObjectId()}@zz.test` });
            await put('User', { role: 'admin', ...uniq(), email: `${new mongoose.Types.ObjectId()}@zz.test` });
            await put('ProviderSubscription', { pricePaid: 99 });
            await put('ProviderSubscription', { pricePaid: 0 });
            const next = await ask(undefined, since);
            assert.strictEqual(next.counts['/admin/users'], 1);
            assert.strictEqual(next.counts['/admin/provider-subscriptions'], 1);
            const after = await ask(undefined, { users: new Date(Date.now() + 1000).toISOString() });
            assert.strictEqual(after.counts['/admin/users'], 0);
        });
        await check('a time that is not a time is ignored', async () => {
            const r = await ask(undefined, { users: 'abc', subscriptions: { $gt: '' } });
            assert.strictEqual(r.counts['/admin/users'], undefined);
            assert.strictEqual(r.counts['/admin/provider-subscriptions'], undefined);
        });
        await check('an admin gets only the sections they may open', async () => {
            const r = await ask({ role: 'admin', permissions: ['/admin/leads', '/admin/coupons'] }, { users: new Date(0).toISOString() });
            assert.deepStrictEqual(Object.keys(r.counts), ['/admin/leads']);
            assert.ok('/admin/withdrawals' in (await ask({ role: 'admin', permissions: [] })).counts, 'none saved means all');
        });
        await check('one count that fails leaves the others', async () => {
            const Combo = mongoose.model('Combo'), real = Combo.countDocuments, log = console.error;
            Combo.countDocuments = () => Promise.reject(new Error('down'));
            console.error = () => {};
            try {
                const { counts } = await ask();
                assert.ok(!('/admin/verify-combos' in counts) && '/admin/bazaar' in counts);
            } finally { Combo.countDocuments = real; console.error = log; }
        });
        console.log(`\n${passed} sidebar count checks passed.`);
    } catch (e) {
        console.error(e); process.exitCode = 1;
    } finally {
        for (const [col, _id] of made) await col.deleteOne({ _id });
        await mongoose.disconnect();
    }
})();
