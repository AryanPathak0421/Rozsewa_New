/**
 * A worker whose dues have reached the cash limit only sees "Pay Admin Now",
 * so Insta Work must not send them jobs or let them accept one. Paying opens
 * it again. Needs a scratch replica set:
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/fixes?replicaSet=rs0 node scripts/instaCashLimitCheck.js
 */
const assert = require('assert');
const mongoose = require('mongoose');
const uri = process.env.TEST_DB_URI;
if (!uri || !/127\.0\.0\.1|localhost/.test(uri)) { console.error('Set TEST_DB_URI to a local scratch database.'); process.exit(1); }

const { Wallet } = require('../models/Wallet');
const Setting = require('../models/Setting');
const Provider = require('../models/Provider');
const InstaJob = require('../models/InstaJob');
const { findCandidates } = require('../services/InstaAssignmentService');
const { acceptJob } = require('../controllers/instaProviderController');
const { cashLimitStatus } = require('../utils/cashLimit');

let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
const call = async (fn, req) => {
    const out = { code: 200 };
    await fn(req, { status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } });
    return out;
};

(async () => {
    await mongoose.connect(uri);
    const saved = await Setting.findOne({ key: 'cash_limits_config' }).lean();
    const cat = new mongoose.Types.ObjectId(), service = { _id: new mongoose.Types.ObjectId(), pricingType: 'per_hour' };
    const at = [75.8577, 22.7196], ids = [];
    const worker = async (balance) => {
        const _id = new mongoose.Types.ObjectId(); ids.push(_id);
        await Provider.collection.insertOne({
            _id, ownerName: 'W', vendorCode: `T${_id}`, mobile: `z${_id}`, providerCategory: 'sewak', status: 'verified', vendorType: cat,
            location: { type: 'Point', coordinates: at },
            instaWork: { enabled: true, services: [{ serviceId: service._id, rate: 0 }], lastPingAt: new Date(), lastPing: { type: 'Point', coordinates: at }, workingHours: { start: '', end: '' } }
        });
        await Wallet.collection.insertOne({ providerId: _id, balance, availableBalance: 0 });
        return _id;
    };
    const config = { matchRadiusKm: 10, pingFreshnessMinutes: 10, maxConcurrentJobs: 1, etaSpeedKmph: 20 };
    const got = async () => (await findCandidates({ service, supplyModel: 'sewak', location: { coordinates: at }, config })).map(c => String(c.providerId)).sort();
    let job;
    try {
        await Setting.updateOne({ key: 'cash_limits_config' }, { $set: { value: { defaultLimit: 1500, categoryLimits: [{ categoryId: String(cat), limit: 500 }] } } }, { upsert: true });
        const fine = await worker(-499), full = await worker(-500);

        await check('Insta Work is offered below the limit and not at it', async () => {
            assert.deepStrictEqual(await got(), [String(fine)]);
        });

        await check('the category limit counts when the category comes with its name', async () => {
            assert.strictEqual((await cashLimitStatus({ _id: full, vendorType: { _id: cat, name: 'Cleaning' } })).over, true);
        });

        await check('a job already offered is refused at the limit, and accepted after paying', async () => {
            const _id = new mongoose.Types.ObjectId();
            await InstaJob.collection.insertOne({ _id, providerId: full, customerId: new mongoose.Types.ObjectId(), serviceId: service._id, serviceName: 'T', jobCode: `T${_id}`, status: 'ASSIGNED', supplyModel: 'sewak', bookingMode: 'now', statusHistory: [] });
            job = _id;
            const req = { params: { id: String(_id) }, body: {}, user: { _id: full, role: 'provider', vendorType: { _id: cat, name: 'Cleaning' } } };
            const no = await call(acceptJob, req);
            assert.strictEqual(no.code, 403); assert.ok(/dues/i.test(no.body.message));
            assert.strictEqual((await InstaJob.findById(_id).lean()).status, 'ASSIGNED');
            await Wallet.updateOne({ providerId: full }, { $set: { balance: 0 } });
            assert.deepStrictEqual((await got()).includes(String(fine)), true);
            const yes = await call(acceptJob, req);
            assert.ok(!/dues/i.test(yes.body?.message || ''), 'dues no longer stop it');
        });
    } finally {
        await Provider.deleteMany({ _id: { $in: ids } }); await Wallet.deleteMany({ providerId: { $in: ids } });
        if (job) await InstaJob.deleteOne({ _id: job });
        if (saved) await Setting.updateOne({ key: 'cash_limits_config' }, { $set: { value: saved.value } });
        else await Setting.deleteOne({ key: 'cash_limits_config' });
    }
    console.log(`\n${passed} Insta cash limit checks passed.`);
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
