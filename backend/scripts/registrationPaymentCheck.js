/**
 * Paying the registration fee (step 9 of partner registration).
 *
 * The button did nothing when the checkout had not loaded, the reason a
 * payment could not start was never shown, and a partner whose signup failed
 * after paying had to pay again. The server now prices the fee itself, charges
 * nothing when the fee is off, and remembers who has already paid.
 *
 *   node scripts/registrationPaymentCheck.js
 *
 * Runs the real controller with Razorpay and the models stubbed; no database.
 */
process.env.RAZORPAY_KEY_ID = 'rzp_test_x';
process.env.RAZORPAY_KEY_SECRET = 'check-secret';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Razorpay: orders are counted, payments answered from `payments`.
let raised = [];
let payments = {};
const rz = require.resolve('razorpay');
require(rz);
require.cache[rz].exports = class {
    constructor() {
        this.orders = {
            create: async (o) => { raised.push(o); return { id: `order_${raised.length}`, ...o }; },
            fetchPayments: async (id) => ({ items: payments[id] || [] })
        };
    }
};
const PaymentOrder = require('../models/PaymentOrder');
const Provider = require('../models/Provider');
const Setting = require('../models/Setting');
const proof = require('../utils/mobileProof');

let settings = {};
let rows = [];
let account = false;
let proved = true;
Object.assign(proof, { isProved: async () => proved });
Setting.find = () => ({ lean: async () => Object.entries(settings).map(([key, value]) => ({ key, value })) });
Provider.exists = async () => (account ? { _id: 'p1' } : null);
PaymentOrder.create = async (d) => { rows.push({ consumedBy: null, createdAt: new Date(), ...d }); };
const mine = (q) => rows.filter(r => r.purpose === 'registration' && r.meta?.mobile === q['meta.mobile'] && !r.providerId);
PaymentOrder.exists = async (q) => (q.orderId
    ? rows.some(r => r.orderId === q.orderId && r.consumedBy === q.consumedBy && r.purpose === q.purpose)
    : mine(q).some(r => r.consumedBy)) || null;
PaymentOrder.find = (q) => ({ sort: () => ({ limit: () => ({ lean: async () => mine(q).filter(r => !r.consumedBy) }) }) });
PaymentOrder.consume = async (orderId, paymentId) => {
    const r = rows.find(x => x.orderId === orderId && !x.consumedBy);
    if (r) r.consumedBy = paymentId;
    return r || null;
};
const { createOrder, verifyPayment } = require('../controllers/paymentController');

const call = (fn, body) => new Promise((resolve) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); } };
    fn({ body, headers: {} }, res);
});
const pay = (body = {}) => call(createOrder, { purpose: 'registration', mobile: '7000000071', amount: 1, ...body });
const sign = (o, p) => crypto.createHmac('sha256', 'check-secret').update(`${o}|${p}`).digest('hex');
const reset = () => { raised = []; payments = {}; rows = []; settings = { vendorCardEnabled: true, vendorCardPrice: 149 }; account = false; proved = true; };

let passed = 0;
const check = async (l, f) => { reset(); await f(); passed += 1; console.log(`  ok  ${l}`); };

(async () => {
    await check('the fee is the one admin set, whatever amount is sent', async () => {
        const r = await pay({ amount: 1 });
        assert.strictEqual(r.code, 200);
        assert.strictEqual(raised[0].amount, 14900);
        assert.strictEqual(rows[0].purpose, 'registration');
        assert.strictEqual(rows[0].meta.mobile, '7000000071');
    });
    await check('nothing is charged when admin has the fee off', async () => {
        for (const off of [false, 'false']) {
            settings.vendorCardEnabled = off;
            assert.strictEqual((await pay()).body.notRequired, true);
        }
        assert.strictEqual(raised.length, 0);
    });
    await check('a paid partner whose signup failed is not charged again', async () => {
        const { body: order } = await pay();
        const paid = { razorpay_order_id: order.id, razorpay_payment_id: 'pay_1', razorpay_signature: sign(order.id, 'pay_1') };
        assert.strictEqual((await call(verifyPayment, paid)).body.success, true);
        assert.strictEqual((await call(verifyPayment, paid)).body.success, true, 'confirming the same payment twice is fine');
        assert.strictEqual((await pay()).body.alreadyPaid, true);
        assert.strictEqual(raised.length, 1);
    });
    await check('a payment the app never confirmed is found at Razorpay', async () => {
        const { body: order } = await pay();
        payments[order.id] = [{ id: 'pay_2', status: 'captured' }];
        assert.strictEqual((await pay()).body.alreadyPaid, true);
        assert.strictEqual(raised.length, 1);
    });
    await check('a failed payment does not count as paid', async () => {
        const { body: order } = await pay();
        payments[order.id] = [{ id: 'pay_3', status: 'failed' }];
        assert.ok((await pay()).body.id);
    });
    await check("someone else's payment does not cover this number", async () => {
        const { body: order } = await pay({ mobile: '7000000072' });
        payments[order.id] = [{ id: 'pay_4', status: 'captured' }];
        assert.ok(!(await pay()).body.alreadyPaid);
    });
    await check('no money is taken for an unverified number or an existing account', async () => {
        proved = false;
        assert.strictEqual((await pay()).body.code, 'MOBILE_NOT_VERIFIED');
        proved = true; account = true;
        assert.strictEqual((await pay()).body.code, 'MOBILE_REGISTERED');
        assert.strictEqual((await pay({ mobile: '123' })).code, 400);
        assert.strictEqual(raised.length, 0);
    });
    await check('step 9 loads the checkout itself and says why it could not start', async () => {
        const page = fs.readFileSync(path.join(__dirname, '../../frontend/src/modules/provider/pages/ProviderRegister.jsx'), 'utf8');
        assert.ok(!/if \(!window\.Razorpay\) return;/.test(page), 'no silent return');
        assert.ok(/await loadRazorpay\(\)/.test(page));
        assert.ok(/purpose: "registration"/.test(page));
        assert.ok(/alreadyPaid/.test(page) && /notRequired/.test(page));
        assert.ok(!/toast\(\{ title: "Payment Error", variant: "destructive" \}\)/.test(page));
    });
    await check("another partner's login left on the phone does not touch the registration payment", async () => {
        const route = require('../routes/paymentRoutes').stack.find(l => l.route?.path === '/order').route;
        const note = route.stack[0].handle;
        const req = { headers: { authorization: 'Bearer stale-or-someone-else' }, body: { purpose: 'registration' } };
        let refused = null; let passed = false;
        await new Promise((resolve) => {
            const res = { status(c) { refused = c; return this; }, json() { resolve(); } };
            note(req, res, () => { passed = true; resolve(); });
        });
        assert.strictEqual(refused, null, 'an expired login must not stop the payment');
        assert.ok(passed && !req.user, 'the order must not be stamped with the other partner');
    });

    console.log(`\n${passed} checks passed`);
    process.exit(0);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
