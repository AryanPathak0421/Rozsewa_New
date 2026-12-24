/**
 * With the Seller Listing Fee set to 0 an ad is posted without a payment.
 * Razorpay takes no order for 0, so nobody could post one. Any other fee
 * still has to be paid. Needs a scratch replica set:
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/freelisting?replicaSet=rs0 node scripts/freeListingCheck.js
 */
const assert = require('assert');
const crypto = require('crypto');
const mongoose = require('mongoose');
const uri = process.env.TEST_DB_URI;
if (!uri || !/127\.0\.0\.1|localhost/.test(uri)) { console.error('Set TEST_DB_URI to a local scratch database.'); process.exit(1); }
process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
process.env.RAZORPAY_KEY_SECRET = 'dummy';

const Setting = require('../models/Setting');
const BazaarAd = require('../models/BazaarAd');
const PaymentOrder = require('../models/PaymentOrder');
const { postAd } = require('../controllers/bazaarController');

let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
const user = { _id: new mongoose.Types.ObjectId(), mobile: '9000000001', isVerified: true };
const ad = {
    title: 'A good car', description: 'Runs well and is kept clean.', category: 'Cars', condition: 'Good', price: 1000,
    images: ['https://x/1.jpg', 'https://x/2.jpg'],
    location: { coordinates: [75.85, 22.71], areaName: 'MG Road', city: 'Indore', state: 'MP', exactAddress: '42 MG Road' },
};
const post = async (extra = {}) => {
    const out = { code: 200 };
    await postAd({ user, body: { ...ad, ...extra } }, { status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } });
    return out;
};
const fee = (listingFee) => Setting.updateOne({ key: 'bazaar_rules' }, { $set: { value: { listingFee } } }, { upsert: true });
let n = 0;
const paid = async (amount) => {
    const orderId = `order_FL${Date.now()}${n += 1}`, paymentId = `pay_FL${Date.now()}${n}`;
    await PaymentOrder.create({ orderId, amount, currency: 'INR', purpose: 'bazaar', userId: user._id });
    return { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: crypto.createHmac('sha256', 'dummy').update(`${orderId}|${paymentId}`).digest('hex') };
};

(async () => {
    await mongoose.connect(uri);
    const saved = await Setting.findOne({ key: 'bazaar_rules' }).lean();
    try {
        await check('a fee of 0 posts the ad for review without a payment', async () => {
            await fee(0);
            const r = await post();
            assert.strictEqual(r.code, 201, JSON.stringify(r.body));
            assert.strictEqual(r.body.data.status, 'pending_review');
            assert.strictEqual(r.body.data.listingFeePaid, 0);
        });
        await check('a fee still has to be paid, and nothing is posted without it', async () => {
            await fee(10);
            const before = await BazaarAd.countDocuments({ sellerId: user._id });
            assert.strictEqual((await post()).code, 400);
            assert.strictEqual((await post({ razorpay_payment_id: 'pay_made_up' })).code, 400);
            assert.strictEqual(await BazaarAd.countDocuments({ sellerId: user._id }), before);
        });
        await check('a paid fee posts the ad and is recorded', async () => {
            const r = await post(await paid(10));
            assert.strictEqual(r.code, 201, JSON.stringify(r.body));
            assert.strictEqual(r.body.data.listingFeePaid, 10);
        });
        await check('a wrong amount is still refused', async () => {
            assert.strictEqual((await post(await paid(1))).code, 400);
        });
        await check('someone who had just paid when it became free is not turned away', async () => {
            const payment = await paid(10);
            await fee(0);
            const r = await post(payment);
            assert.strictEqual(r.code, 201, JSON.stringify(r.body));
            assert.strictEqual(r.body.data.listingFeePaid, 10);
        });
        console.log(`\n${passed} free listing checks passed.\n`);
    } finally {
        await BazaarAd.deleteMany({ sellerId: user._id });
        await PaymentOrder.deleteMany({ userId: user._id });
        if (saved) await Setting.updateOne({ key: 'bazaar_rules' }, { $set: { value: saved.value } });
        else await Setting.deleteOne({ key: 'bazaar_rules' });
        await mongoose.disconnect();
    }
})().catch((e) => { console.error(e); process.exit(1); });
