/**
 * Unpaid online jobs, weekly payouts, status jumps, the decline alert.
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/x?replicaSet=rs0 node scripts/heldPayoutCheck.js
 *
 * Needs a scratch LOCAL replica set (transactions); it drops that database.
 * .env is not read and every message sender is stubbed.
 */
const uri = process.env.TEST_DB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(uri)) { console.error('Set TEST_DB_URI to a local scratch database.'); process.exit(1); }
Object.assign(process.env, { RAZORPAY_KEY_ID: 'x', RAZORPAY_KEY_SECRET: 'test', RAZORPAY_WEBHOOK_SECRET: 'hook', JWT_SECRET: 'x' });

const assert = require('assert');
const crypto = require('crypto');
const mongoose = require('mongoose');
const sent = [];
const stub = (file, exports) => { const id = require.resolve(file); require.cache[id] = { id, filename: id, loaded: true, exports }; };
stub('../config/notificationService', { notifyUser: async (a) => { sent.push(a); }, sendNotificationToUser: async () => {} });
stub('../services/whatsappService', new Proxy({}, { get: () => async () => {} }));
const io = require('../config/socket').initSocket(require('http').createServer());

const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const PaymentOrder = require('../models/PaymentOrder');
const Withdrawal = require('../models/Withdrawal');
const FinancialLedger = require('../models/FinancialLedger');
const { Wallet, Transaction } = require('../models/Wallet');
const bookings = require('../controllers/bookingController');
const payments = require('../controllers/paymentController');
const withdrawals = require('../controllers/withdrawalController');
const { runWeeklyPayouts } = require('../cron/payouts');
const { settleHeldPayout } = require('../services/HeldPayoutService');

let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
const call = (fn, { id, body = {}, user, headers = {} }) => new Promise((resolve, reject) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); } };
    Promise.resolve(fn({ params: { id }, body, user, headers, socket: {} }, res)).catch(reject);
});
const customer = { _id: new mongoose.Types.ObjectId(), role: 'customer' };
let n = 0, provider, me;
const newProvider = async (extra = {}) => {
    n += 1;
    provider = await Provider.create({
        ownerName: 'T', shopName: 'T', mobile: `90000000${10 + n}`, password: 'secret1', vendorCode: `V${n}`, address: 'a', city: 'c', state: 's',
        commissionOverride: { enabled: true, rate: 10 }, freeTrial: { usedServices: 99 }, ...extra
    });
    me = { _id: provider._id, role: 'provider', ownerName: 'T' };
};
const job = (extra = {}) => Booking.create({
    userId: customer._id, providerId: provider._id, serviceName: 'S', serviceId: 's', bookingDate: '2026-01-01', bookingTime: '10:00',
    totalAmount: 1000, address: 'a', status: 'started', endOTP: '4321', paymentMode: 'now', ...extra
});
const wallet = async () => (await Wallet.findOne({ providerId: provider._id }).lean()) || { balance: 0, availableBalance: 0 };
const finish = (b) => call(bookings.verifyEndOTP, { id: b._id, body: { otp: '4321' }, user: me });
const order = (b, amount = 1000) => PaymentOrder.create({ orderId: `o${b._id}`, amount, purpose: 'booking', bookingId: b._id });
const proof = (b) => ({
    razorpay_order_id: `o${b._id}`, razorpay_payment_id: `p${b._id}`, bookingId: String(b._id),
    razorpay_signature: crypto.createHmac('sha256', 'test').update(`o${b._id}|p${b._id}`).digest('hex')
});
const webhook = (b, paise = 100000) => {
    const body = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: `p${b._id}`, order_id: `o${b._id}`, amount: paise } } } }));
    return call(payments.razorpayWebhook, { body, headers: { 'x-razorpay-signature': crypto.createHmac('sha256', 'hook').update(body).digest('hex') } });
};

(async () => {
    await mongoose.connect(uri);
    await mongoose.connection.dropDatabase();
    // Every collection and index first: building one mid-transaction conflicts with it.
    const dir = require('path').join(__dirname, '..', 'models');
    require('fs').readdirSync(dir).forEach(f => require(`${dir}/${f}`));
    for (const m of Object.values(mongoose.models)) { await m.createCollection(); await m.syncIndexes(); }

    await check('already paid online: credited at completion, as before', async () => {
        await newProvider();
        const b = await job({ paymentStatus: 'paid' });
        assert.strictEqual((await finish(b)).code, 200);
        assert.strictEqual((await wallet()).availableBalance, 900);
        assert.strictEqual((await Booking.findById(b._id)).onlinePayoutHeld, false);
    });
    await check('cash job: only the commission is taken, as before', async () => {
        await newProvider();
        assert.strictEqual((await finish(await job({ paymentMode: 'after' }))).code, 200);
        const w = await wallet();
        assert.deepStrictEqual([w.balance, w.availableBalance], [-100, 0]);
    });
    await check('unpaid online job: completes, credits nothing, then pays out once when paid', async () => {
        await newProvider();
        const b = await job();
        assert.strictEqual((await finish(b)).code, 200);
        assert.strictEqual((await wallet()).availableBalance, 0);
        assert.strictEqual(await Transaction.countDocuments({ bookingId: b._id }), 0);
        await order(b);
        assert.strictEqual((await call(payments.verifyPayment, { body: proof(b) })).code, 200);
        assert.strictEqual((await wallet()).availableBalance, 900);
        await webhook(b); await settleHeldPayout(b._id);
        assert.strictEqual((await wallet()).availableBalance, 900);
        assert.strictEqual(await FinancialLedger.countDocuments({ booking: b._id }), 1);
    });
    await check('webhook first: the bill settles, and the app confirmation still succeeds', async () => {
        await newProvider();
        const b = await job();
        await finish(b); await order(b);
        assert.strictEqual((await webhook(b, 100)).code, 200);
        assert.strictEqual((await Booking.findById(b._id)).paymentStatus, 'pending', 'wrong amount is ignored');
        await webhook(b);
        assert.strictEqual((await wallet()).availableBalance, 900);
        assert.strictEqual((await call(payments.verifyPayment, { body: proof(b) })).body.success, true);
        assert.strictEqual((await wallet()).availableBalance, 900);
    });
    await check('"skip online, cash collected": commission only, not cash plus a payout', async () => {
        await newProvider();
        const b = await job();
        await finish(b);
        const body = { status: 'completed', paymentStatus: 'paid', paymentMode: 'after' };
        assert.strictEqual((await call(bookings.updateBookingStatusByProvider, { id: b._id, body, user: customer })).code, 403);
        assert.strictEqual((await call(bookings.updateBookingStatusByProvider, { id: b._id, body, user: me })).code, 200);
        const w = await wallet();
        assert.deepStrictEqual([w.balance, w.availableBalance], [-100, 0]);
    });
    await check('concurrent settlement credits once', async () => {
        await newProvider();
        const b = await job();
        await finish(b);
        await Booking.updateOne({ _id: b._id }, { paymentStatus: 'paid' });
        await Promise.all([1, 2, 3, 4].map(() => settleHeldPayout(b._id)));
        assert.strictEqual((await wallet()).availableBalance, 900);
    });
    await check('status jumps are refused; cancel and reschedule still work', async () => {
        await newProvider();
        const b = await job({ status: 'confirmed' });
        for (const status of ['completed', 'started', 'confirmed_x']) {
            assert.strictEqual((await call(bookings.updateBooking, { id: b._id, body: { status }, user: customer })).code, 400);
        }
        for (const status of ['completed', 'started']) for (const user of [customer, me]) {
            assert.strictEqual((await call(bookings.updateBookingStatusByProvider, { id: b._id, body: { status }, user })).code, 400);
        }
        assert.strictEqual((await call(bookings.updateBookingStatusByProvider, { id: b._id, body: { status: 'on_the_way' }, user: me })).code, 200);
        const p = await job({ status: 'pending' });
        assert.strictEqual((await call(bookings.updateBooking, { id: p._id, body: { bookingDate: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), bookingTime: '11:00' }, user: customer })).code, 200);
        assert.strictEqual((await call(bookings.updateBooking, { id: p._id, body: { status: 'cancelled' }, user: customer })).body.status, 'cancelled');
    });
    await check('weekly payout: earnings only, held, once; rejecting returns them', async () => {
        await Wallet.deleteMany({});
        await newProvider({ kycVerified: true, bankDetails: { accountNumber: '12345678' } });
        await Wallet.create({ providerId: provider._id, balance: 5000, availableBalance: 700 });
        assert.strictEqual(await runWeeklyPayouts(), 1);
        assert.strictEqual(await runWeeklyPayouts(), 0);
        let w = await wallet();
        assert.deepStrictEqual([w.balance, w.availableBalance], [5000, 0]);
        const wd = await Withdrawal.findOne({ providerId: provider._id });
        assert.strictEqual(wd.amount, 700);
        assert.strictEqual((await call(withdrawals.updateWithdrawalStatus, { id: String(wd._id), body: { status: 'rejected' } })).code, 200);
        assert.strictEqual((await wallet()).availableBalance, 700);
    });
    await check('old weekly requests that held nothing: cannot be approved, rejecting adds no money', async () => {
        const wd = await Withdrawal.create({ providerId: provider._id, amount: 5000 });
        assert.strictEqual((await call(withdrawals.updateWithdrawalStatus, { id: String(wd._id), body: { status: 'approved' } })).code, 400);
        assert.strictEqual((await call(withdrawals.updateWithdrawalStatus, { id: String(wd._id), body: { status: 'rejected' } })).code, 200);
        assert.strictEqual((await wallet()).availableBalance, 700);
    });
    await check('a declined direct booking tells the customer', async () => {
        const b = await job({ status: 'pending' });
        const on = {};
        io.of('/').listeners('connection')[0]({ id: 's', data: { id: String(provider._id), role: 'provider' }, on: (e, f) => { on[e] = f; }, join() {} });
        sent.length = 0;
        await on.reject_booking({ bookingId: b._id });
        assert.strictEqual(String(sent[0]?.userId), String(customer._id));
        assert.ok(/declined/.test(sent[0].message));
    });

    console.log(`\n${passed} checks passed.`);
    await mongoose.connection.dropDatabase();
    process.exit(0);
})().catch(err => { console.error('\nFAILED:', err); process.exit(1); });
