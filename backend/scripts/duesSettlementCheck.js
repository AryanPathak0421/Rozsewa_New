/**
 * Dues are taken from withdrawable earnings by themselves, once admin allows it.
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/x?replicaSet=rs0 node scripts/duesSettlementCheck.js
 *
 * Needs a scratch LOCAL replica set (transactions); it drops that database.
 * .env is not read and every message sender is stubbed.
 */
const uri = process.env.TEST_DB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(uri)) { console.error('Set TEST_DB_URI to a local scratch database.'); process.exit(1); }
Object.assign(process.env, { RAZORPAY_KEY_ID: 'x', RAZORPAY_KEY_SECRET: 'test', RAZORPAY_WEBHOOK_SECRET: 'hook', JWT_SECRET: 'x' });

const assert = require('assert');
const mongoose = require('mongoose');
const sent = [];
const stub = (file, exports) => { const id = require.resolve(file); require.cache[id] = { id, filename: id, loaded: true, exports }; };
stub('../config/notificationService', { notifyUser: async (a) => { sent.push(a); }, sendNotificationToUser: async () => {} });
stub('../services/whatsappService', new Proxy({}, { get: () => async () => {} }));
require('../config/socket').initSocket(require('http').createServer());

const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const Setting = require('../models/Setting');
const Withdrawal = require('../models/Withdrawal');
const FinancialLedger = require('../models/FinancialLedger');
const KitDue = require('../models/KitDue');
const { Wallet, Transaction } = require('../models/Wallet');
const bookings = require('../controllers/bookingController');
const withdrawals = require('../controllers/withdrawalController');
const wallets = require('../controllers/walletController');
const { getCommissionData } = require('../controllers/commissionController');
const { runWeeklyPayouts } = require('../cron/payouts');
const { runKitDueDeductions } = require('../cron/kitDuesJobs');
const { settle: settleInsta } = require('../services/InstaSettlementService');
const { waiveCommission } = require('../services/CommissionWaiverService');
const { settleHeldPayout } = require('../services/HeldPayoutService');
const Dues = require('../services/DuesSettlementService');

let passed = 0;
const check = async (l, f) => { sent.length = 0; await f(); passed += 1; console.log(`  ok  ${l}`); };
const call = (fn, { id, body = {}, query = {}, user }) => new Promise((resolve, reject) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, set() { return this; }, json(b) { resolve({ code: this.code, body: b }); } };
    Promise.resolve(fn({ params: { id }, body, query, user, headers: {}, socket: {} }, res)).catch(reject);
});
const admin = { _id: new mongoose.Types.ObjectId(), role: 'superadmin', name: 'A' };
const customer = { _id: new mongoose.Types.ObjectId(), role: 'customer' };
let n = 0, provider, me;
/** A partner with these dues (a positive number) and withdrawable earnings. */
const partner = async (dues, earnings, extra = {}) => {
    n += 1;
    provider = await Provider.create({
        ownerName: 'T', shopName: 'T', mobile: `90000000${10 + n}`, password: 'secret1', vendorCode: `V${n}`, address: 'a', city: 'c', state: 's',
        commissionOverride: { enabled: true, rate: 10 }, freeTrial: { usedServices: 99 }, kycVerified: true, bankDetails: { accountNumber: `123456${10 + n}` }, ...extra
    });
    me = { _id: provider._id, role: 'provider', ownerName: 'T' };
    await Wallet.create({ providerId: provider._id, balance: dues ? -dues : 0, availableBalance: earnings });
};
const job = (extra = {}) => Booking.create({
    userId: customer._id, providerId: provider._id, serviceName: 'S', serviceId: 's', bookingDate: '2026-01-01', bookingTime: '10:00',
    totalAmount: 1000, address: 'a', status: 'started', endOTP: '4321', paymentMode: 'now', ...extra
});
const finish = (b) => call(bookings.verifyEndOTP, { id: b._id, body: { otp: '4321' }, user: me });
const money = async () => { const w = await Wallet.findOne({ providerId: provider._id }).lean(); return [w.balance, w.availableBalance]; };
const cuts = () => FinancialLedger.find({ provider: provider._id, ledgerType: 'DUES_SETTLEMENT' }).lean();
const allow = (enabled) => Setting.findOneAndUpdate({ key: 'auto_dues_settlement' }, { value: { enabled } }, { upsert: true });

(async () => {
    await mongoose.connect(uri);
    await mongoose.connection.dropDatabase();
    // Every collection and index first: building one mid-transaction conflicts with it.
    const dir = require('path').join(__dirname, '..', 'models');
    require('fs').readdirSync(dir).forEach(f => require(`${dir}/${f}`));
    for (const m of Object.values(mongoose.models)) { await m.createCollection(); await m.syncIndexes(); }

    await check('until admin allows it nothing is cut, and withdrawals work as before', async () => {
        await partner(300, 1000);
        assert.strictEqual(await Dues.settleDues(provider._id), 0);
        assert.strictEqual(await Dues.sweepDues(), 0);
        assert.strictEqual((await call(withdrawals.requestWithdrawal, { body: { amount: 1000 }, user: me })).code, 201);
        assert.deepStrictEqual(await money(), [-300, 0]);
        await Wallet.deleteMany({});
    });
    await check('admin sees who would be cut before allowing it; allowing it cuts them', async () => {
        await partner(300, 1000); const a = provider;
        await partner(300, 200); const b = provider;
        await partner(50, 0); await partner(0, 500);
        await Wallet.create({ userId: customer._id, balance: -10, availableBalance: 100 });
        const seen = await call(Dues.getAutoDues, { user: admin });
        assert.strictEqual(seen.body.enabled, false);
        assert.strictEqual(seen.body.total, 500);
        assert.deepStrictEqual(seen.body.partners.map(p => [p.dues, p.earnings, p.cut]), [[300, 1000, 300], [300, 200, 200]]);
        assert.strictEqual((await call(Dues.setAutoDues, { body: { enabled: 'yes' }, user: admin })).code, 400);
        const on = await call(Dues.setAutoDues, { body: { enabled: true }, user: admin });
        assert.deepStrictEqual([on.body.enabled, on.body.cutTotal], [true, 500]);
        provider = a; assert.deepStrictEqual(await money(), [0, 700]);
        provider = b; assert.deepStrictEqual(await money(), [-100, 0]);
        const c = await Wallet.findOne({ userId: customer._id }).lean();
        assert.deepStrictEqual([c.balance, c.availableBalance], [-10, 100], 'a customer wallet is never touched');
        assert.strictEqual((await call(Dues.getAutoDues, { user: admin })).body.total, 0);
        await Wallet.deleteMany({});
    });
    await check('both balances, the ledger, the statement and the partner agree; paise too', async () => {
        await partner(40.48, 100.1);
        assert.strictEqual(await Dues.settleDues(provider._id), 40.48);
        assert.deepStrictEqual(await money(), [0, 59.62]);
        const [row] = await cuts();
        assert.deepStrictEqual([row.amount, row.previousBalance, row.newBalance], [40.48, -40.48, 0]);
        assert.strictEqual((await Provider.findById(provider._id)).walletBalance, 0);
        assert.strictEqual(sent.length, 1);
        assert.ok(/40\.48/.test(sent[0].message));
        assert.strictEqual(await Dues.settleDues(provider._id), 0);
        assert.strictEqual(sent.length, 1, 'nothing cut, nothing said');
    });
    await check('many at once cut once', async () => {
        await partner(300, 1000);
        await Promise.all(Array.from({ length: 8 }, () => Dues.settleDues(provider._id)));
        assert.deepStrictEqual(await money(), [0, 700]);
        assert.strictEqual((await cuts()).length, 1);
        assert.strictEqual(await Transaction.countDocuments({ providerId: provider._id }), 1);
    });
    await check('a withdrawal racing the cut can never take the same money twice', async () => {
        await partner(300, 1000);
        await Promise.all([Dues.settleDues(provider._id), call(withdrawals.requestWithdrawal, { body: { amount: 1000 }, user: me }), Dues.settleDues(provider._id)]);
        const [b, a] = await money();
        const out = (await Withdrawal.find({ providerId: provider._id }).lean()).reduce((s, w) => s + w.amount, 0);
        assert.strictEqual(b + a + out, 700);
        assert.ok(a >= 0 && b <= 0);
    });
    await check('a cash job: its commission comes out of earnings at once', async () => {
        await partner(0, 1000);
        assert.strictEqual((await finish(await job({ paymentMode: 'after' }))).code, 200);
        assert.deepStrictEqual(await money(), [0, 900]);
    });
    await check('an online job: its payout clears old dues first', async () => {
        await partner(300, 0);
        await finish(await job({ paymentStatus: 'paid' }));
        assert.deepStrictEqual(await money(), [0, 600]);
        await partner(300, 0);
        const b = await job();
        await finish(b);
        assert.deepStrictEqual(await money(), [-300, 0]);
        await Booking.updateOne({ _id: b._id }, { paymentStatus: 'paid' });
        await settleHeldPayout(b._id);
        assert.deepStrictEqual(await money(), [0, 600]);
    });
    await check('insta work: online payout and cash commission', async () => {
        const InstaJob = require('../models/InstaJob');
        for (const [mode, start, end] of [['online', [300, 0], [0, 600]], ['cash', [0, 1000], [0, 900]]]) {
            await partner(...start);
            const _id = new mongoose.Types.ObjectId();
            await InstaJob.collection.insertOne({ _id, providerId: provider._id, jobCode: `J${n}` });
            const r = await settleInsta({ _id, providerId: provider._id, finalAmount: 1000, paymentMode: mode, serviceName: 'S', jobCode: `J${n}` });
            assert.strictEqual(r.ok, true, r.reason);
            assert.deepStrictEqual(await money(), end, mode);
        }
    });
    await check('a cancellation penalty comes out of earnings', async () => {
        await partner(0, 1000);
        const b = await job({ status: 'confirmed' });
        assert.strictEqual((await call(bookings.updateBookingStatusByProvider, { id: b._id, body: { status: 'cancelled', cancellationReason: 'My vehicle broke down' }, user: me })).code, 200);
        assert.deepStrictEqual(await money(), [0, 900]);
        assert.strictEqual((await call(wallets.getWallet, { user: me })).body.duesFromEarnings, true);
    });
    await check('withdrawal: dues first, the rest can be withdrawn, and the refusal says why', async () => {
        await partner(300, 1000);
        const no = await call(withdrawals.requestWithdrawal, { body: { amount: 1000 }, user: me });
        assert.strictEqual(no.code, 400);
        assert.ok(/300/.test(no.body.message) && /700/.test(no.body.message), no.body.message);
        assert.strictEqual((await call(withdrawals.requestWithdrawal, { body: { amount: 700 }, user: me })).code, 201);
        assert.deepStrictEqual(await money(), [0, 0]);
        await partner(300, 200);
        const none = await call(withdrawals.requestWithdrawal, { body: { amount: 200 }, user: me });
        assert.ok(none.code === 400 && /Nothing is left/.test(none.body.message));
        assert.deepStrictEqual(await money(), [-100, 0]);
    });
    await check('kit instalments due no longer lock the payout once earnings covered them', async () => {
        await partner(100, 500);
        await KitDue.create({ sewakId: provider._id, orderId: new mongoose.Types.ObjectId(), totalDue: 500, balance: 400, frequency: 'weekly', instalmentAmount: 100, nextDeductionDate: new Date(Date.now() - 1000) });
        assert.strictEqual((await call(withdrawals.requestWithdrawal, { body: { amount: 100 }, user: me })).code, 201);
        assert.deepStrictEqual(await money(), [0, 300]);
        await runKitDueDeductions();
        assert.deepStrictEqual(await money(), [0, 200]);
        await KitDue.deleteMany({});
    });
    await check('a rejected withdrawal comes back, less the dues', async () => {
        await partner(0, 500);
        await call(withdrawals.requestWithdrawal, { body: { amount: 500 }, user: me });
        await Wallet.updateOne({ providerId: provider._id }, { balance: -200 });
        const w = await Withdrawal.findOne({ providerId: provider._id });
        const done = await call(withdrawals.updateWithdrawalStatus, { id: w._id, body: { status: 'rejected', reason: 'x' }, user: admin });
        assert.strictEqual(done.code, 200);
        assert.deepStrictEqual(await money(), [0, 300]);
    });
    await check('weekly payout pays what is left after the dues', async () => {
        await Wallet.deleteMany({});
        await partner(300, 1000);
        const big = provider;
        await partner(300, 600); // 300 left: under the weekly minimum
        assert.strictEqual(await runWeeklyPayouts(), 1);
        assert.deepStrictEqual(await money(), [0, 300]);
        provider = big;
        assert.deepStrictEqual(await money(), [0, 0]);
        assert.strictEqual((await Withdrawal.findOne({ providerId: big._id })).amount, 700);
    });
    await check('commission given back returns to where it was taken from', async () => {
        const giveBack = async (dues, earnings) => {
            await partner(dues, earnings);
            const b = await job({ paymentMode: 'after' });
            await finish(b);
            assert.ok(await waiveCommission(b._id, { reason: 'x' }));
            return money();
        };
        assert.deepStrictEqual(await giveBack(0, 1000), [0, 1000], 'cut from earnings: back to earnings');
        assert.deepStrictEqual(await giveBack(0, 40), [0, 40], 'partly cut: dues cleared, the rest to earnings');
        assert.deepStrictEqual(await giveBack(0, 0), [0, 0], 'still owed: the dues go');
        await partner(0, 0);
        await Wallet.updateOne({ providerId: provider._id }, { balance: 500 });
        const b = await job({ paymentMode: 'after' });
        await finish(b); await waiveCommission(b._id, { reason: 'x' });
        assert.deepStrictEqual(await money(), [500, 0], 'paid from prepaid money: back to prepaid');
    });
    await check('the cut is not counted as spending again, and admin counts it as settled', async () => {
        await partner(0, 1000);
        await finish(await job({ paymentMode: 'after' }));
        const w = (await call(wallets.getWallet, { user: me })).body;
        assert.strictEqual(w.totalSpent, 100);
        assert.ok(w.transactions.some(t => t.kind === 'dues_settlement' && t.amount === 100));
        const row = (await call(getCommissionData, { query: {}, user: admin })).body.settlements.find(s => String(s.providerId) === String(provider._id));
        assert.deepStrictEqual([row.totalSettled, row.currentDues], [100, 0]);
    });
    await check('the daily sweep picks up anything left; switching off stops it', async () => {
        await partner(300, 1000);
        assert.strictEqual(await Dues.sweepDues(), 300);
        assert.deepStrictEqual(await money(), [0, 700]);
        await call(Dues.setAutoDues, { body: { enabled: false }, user: admin });
        await partner(300, 1000);
        assert.strictEqual(await Dues.sweepDues(), 0);
        assert.deepStrictEqual(await money(), [-300, 1000]);
    });

    console.log(`\n${passed} checks passed.`);
    await mongoose.connection.dropDatabase();
    process.exit(0);
})().catch(err => { console.error('\nFAILED:', err); process.exit(1); });
