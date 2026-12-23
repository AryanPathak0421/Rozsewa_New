/**
 * A partner's own service (one RozSewa's list does not have) goes on sale only
 * after admin approves it. Until then it is a request, not a service, so no
 * customer screen, booking or combo can reach it.
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/fixes?replicaSet=rs0 node scripts/ownServiceApprovalCheck.js
 *
 * Needs the scratch database; skipped without it.
 */
const assert = require('assert');
const uri = process.env.TEST_DB_URI;
if (!uri || !/127\.0\.0\.1|localhost/.test(uri)) { console.log('skipped: no scratch database (TEST_DB_URI)'); process.exit(0); }
const mongoose = require('mongoose');
const notes = require.resolve('../config/notificationService');
const sent = [];
require(notes);
require.cache[notes].exports = { ...require.cache[notes].exports, sendNotificationToUser: async (...a) => { sent.push(a); } };
const Provider = require('../models/Provider');
const Category = require('../models/Category');
const Service = require('../models/Service');
const ServiceRequest = require('../models/ServiceRequest');
const c = require('../controllers/serviceRequestController');

const tag = `OwnSvc${Date.now()}`;
let partner; let other; let sewak; let cat; let leadCat;
const call = (fn, { body = {}, params = {}, query = {}, user = partner } = {}) => new Promise((resolve) => {
    const res = { code: 200, status(s) { this.code = s; return this; }, json(b) { resolve({ code: this.code, body: b }); } };
    fn({ body, params, query, user: { _id: user._id, role: 'provider' } }, res);
});
const ask = (body = {}, user) => call(c.createServiceRequest, { user, body: { name: 'Chimney Deep Clean', price: 700, duration: '2 hours', serviceType: ['home'], description: 'Full clean', ...body } });
const review = (rid, body) => call(c.reviewServiceRequest, { params: { id: rid }, body });
let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };

(async () => {
    await mongoose.connect(uri);
    cat = await Category.create({ name: `${tag} Cleaning`, services: [{ name: 'Sofa Cleaning', basePrice: 300 }] });
    leadCat = await Category.create({ name: `${tag} Events`, businessModel: 'lead', services: [] });
    const make = (n, extra) => Provider.create({ mobile: `7${String(Date.now()).slice(-8)}${n}`, ownerName: 'Own Svc', shopName: 'Own Svc Shop', password: 'Test@123', vendorCode: `${tag}${n}`, vendorType: cat._id, providerCategory: 'partner', status: 'verified', address: 'a', city: 'b', state: 'c', ...extra });
    partner = await make(1); other = await make(2, { vendorType: leadCat._id }); sewak = await make(3, { providerCategory: 'sewak' });
    try {
        let rid;
        await check('a request is saved as waiting, and no service is made', async () => {
            const r = await ask();
            assert.strictEqual(r.code, 201, JSON.stringify(r.body));
            rid = r.body._id;
            assert.strictEqual(r.body.status, 'pending');
            assert.strictEqual(await Service.countDocuments({ providerId: partner._id }), 0);
        });
        await check('bad or repeated requests are refused', async () => {
            assert.strictEqual((await ask({ name: ' chimney deep clean ' })).code, 409, 'already waiting');
            assert.strictEqual((await ask({ name: 'sofa cleaning' })).code, 409, "in RozSewa's list");
            for (const bad of [{ name: 'ab' }, { name: { $gt: '' } }, { price: 0 }, { price: 100001 }, { duration: '' }, { image: 'data:x' }]) {
                assert.strictEqual((await ask({ name: 'Another One', ...bad })).code, 400, JSON.stringify(bad));
            }
            assert.strictEqual((await ask({}, sewak)).code, 403, 'a Sewak works from the fixed list');
        });
        await check('admin approves: it goes on sale once, with what the partner entered', async () => {
            const both = await Promise.all([review(rid, { status: 'approved' }), review(rid, { status: 'approved' })]);
            assert.deepStrictEqual(both.map(b => b.code).sort(), [200, 409]);
            const made = await Service.find({ providerId: partner._id }).lean();
            assert.strictEqual(made.length, 1);
            assert.strictEqual(made[0].name, 'Chimney Deep Clean');
            assert.strictEqual(made[0].price, 700);
            assert.strictEqual(made[0].duration, '2 hours');
            assert.strictEqual(made[0].visible, true);
            assert.strictEqual(made[0].category, cat.name);
            assert.strictEqual((await ask()).code, 409, 'already offered');
        });
        await check('admin rejects with a reason the partner can read; nothing goes on sale', async () => {
            const r = await ask({ name: 'Roof Painting' });
            assert.strictEqual((await review(r.body._id, { status: 'rejected' })).code, 400, 'a reason is needed');
            assert.strictEqual((await review(r.body._id, { status: 'live' })).code, 400);
            assert.strictEqual((await review(r.body._id, { status: 'rejected', reason: 'Not in this category' })).code, 200);
            const list = (await call(c.getMyServiceRequests)).body;
            assert.strictEqual(list.find(x => x.name === 'Roof Painting').rejectionReason, 'Not in this category');
            assert.strictEqual(await Service.countDocuments({ providerId: partner._id }), 1);
            assert.ok(sent.some(s => s[1] === 'provider'), 'the partner is told');
        });
        await check('a partner sees and withdraws only their own requests', async () => {
            const r = await ask({ name: 'Tank Cleaning' });
            assert.strictEqual((await call(c.getMyServiceRequests, { user: other })).body.length, 0);
            assert.strictEqual((await call(c.withdrawServiceRequest, { user: other, params: { id: r.body._id } })).code, 404);
            assert.strictEqual((await call(c.withdrawServiceRequest, { params: { id: r.body._id } })).code, 200);
            assert.strictEqual((await review(r.body._id, { status: 'approved' })).code, 404);
        });
        await check('a lead-based partner is asked for no price', async () => {
            const r = await ask({ name: 'Stage Decor', price: undefined, duration: '' }, other);
            assert.strictEqual(r.code, 201, JSON.stringify(r.body));
            assert.strictEqual((await review(r.body._id, { status: 'approved' })).code, 200);
            assert.strictEqual((await Service.findOne({ providerId: other._id }).lean()).price, 0);
        });
        await check('admin list: waiting ones, with the partner', async () => {
            await ask({ name: 'Mirror Polish' });
            const r = (await call(c.listServiceRequests, { query: { status: 'pending' } })).body;
            const row = r.items.find(x => x.name === 'Mirror Polish' && String(x.providerId?._id) === String(partner._id));
            assert.ok(row && row.providerId.shopName);
            assert.ok(r.pending >= 1);
            assert.strictEqual(row.providerId.password, undefined);
        });
        await check('the routes are guarded', async () => {
            const read = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
            assert.ok(/get\('\/service-requests', protect, admin,/.test(read('routes/adminRoutes.js')));
            assert.ok(/patch\('\/service-requests\/:id', protect, admin,/.test(read('routes/adminRoutes.js')));
            assert.ok(/post\('\/requests', protect,/.test(read('routes/serviceRoutes.js')));
        });
        console.log(`\n${passed} checks passed`);
    } finally {
        const ids = [partner, other, sewak].filter(Boolean).map(p => p._id);
        await Promise.all([Service.deleteMany({ providerId: { $in: ids } }), ServiceRequest.deleteMany({ providerId: { $in: ids } }), Provider.deleteMany({ _id: { $in: ids } }), Category.deleteMany({ _id: { $in: [cat?._id, leadCat?._id] } })]);
        await mongoose.disconnect();
    }
    process.exit(0);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
