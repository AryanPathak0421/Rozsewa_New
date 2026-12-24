/**
 * Regression tests for the audit findings (see PROGRESS.md for the numbers).
 *
 *   TEST_DB_URI="mongodb://127.0.0.1:27119/fixes?replicaSet=rs0" node scripts/auditFixesCheck.js [number ...]
 *
 * Boots the real API in this process on a scratch LOCAL replica set, which it
 * drops. Messages and the refund gateway are stubbed, keys are dummies.
 */
const uri = process.env.TEST_DB_URI || '';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(uri)) { console.error('Set TEST_DB_URI to a local scratch database.'); process.exit(1); }
const PORT = process.env.TEST_PORT || '5097';
Object.assign(process.env, {
    MONGODB_URI: uri, PORT, JWT_SECRET: 'test', RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'dummy', RAZORPAY_WEBHOOK_SECRET: 'hook',
    WHATSAPP_API_KEY: '', SMSINDIAHUB_API_KEY: '', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1', FIREBASE_SERVICE_ACCOUNT: ''
});
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const stub = (file, exports) => { const id = require.resolve(file); require.cache[id] = { id, filename: id, loaded: true, exports }; };
const sent = [];
stub('../config/firebase', {});
const told = [];
stub('../config/notificationService', { notifyUser: async (m) => { told.push(m); }, sendNotificationToUser: async (id, role, m) => { sent.push(m); } });
// Razorpay is out of reach here; a test that needs an order sets newOrder.
let newOrder = null;
const Gateway = require('razorpay');
stub('razorpay', class extends Gateway {
    constructor(keys) { super(keys); const { create } = this.orders; this.orders.create = (o) => (newOrder ? newOrder(o) : create(o)); }
});
stub('../utils/emailService', { sendEmail: async () => ({ success: true }) });
const log = console.log;
const err = console.error;
console.log = () => {};
console.error = () => {};

const model = (name) => require(`../models/${name}`);
const http = async (method, url, { token, body, headers = {} } = {}) => {
    const r = await fetch(`http://127.0.0.1:${PORT}/api${url}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
        body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body))
    });
    const t = await r.text();
    let j;
    try { j = JSON.parse(t); } catch { j = t; }
    return { code: r.status, body: j };
};
const sign = (id) => require('jsonwebtoken').sign({ id }, 'test', { expiresIn: '1h' });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const day = (d = 3) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
let n = 100000000;
const mob = () => `7${++n}`;
let cat;
const user = async (role = 'customer') => {
    const mobile = mob();
    const u = await model('User').create({ name: role, mobile, email: `u${mobile}@t.co`, password: 'Secret12', role });
    return { id: String(u._id), mobile, token: sign(u._id) };
};
const partner = async (extra = {}) => {
    const mobile = mob();
    const p = await model('Provider').create({
        ownerName: 'P', shopName: 'P', mobile, password: 'Secret12', vendorCode: `V${mobile}`, address: 'A', city: 'Indore', state: 'MP',
        status: 'verified', kycVerified: true, isHomeVisitAvailable: true, vendorType: cat._id,
        location: { type: 'Point', coordinates: [75.85, 22.71] }, commissionOverride: { enabled: true, rate: 10 }, freeTrial: { usedServices: 9 }, ...extra
    });
    return { id: String(p._id), mobile, token: sign(p._id) };
};
const wallet = async (id) => (await model('Wallet').Wallet.findOne({ $or: [{ providerId: id }, { userId: id }] }).lean()) || { balance: 0, availableBalance: 0 };
const get = (id) => model('Booking').findById(id).lean();
const service = (p, extra = {}) => model('Service').create({ providerId: p?.id, name: 'Deep Clean', category: 'Cleaning', categoryId: cat._id, price: 1000, ...extra });
let slot = 0;
const bodyFor = (p, s, extra = {}) => {
    slot += 1;
    return {
        providerId: p?.id, serviceName: 'Deep Clean', serviceId: String(s._id), items: [{ id: String(s._id), qty: 1 }],
        bookingDate: day(2 + Math.floor(slot / 5)), bookingTime: `${10 + (slot % 5) * 2}:00`, totalAmount: 1,
        address: 'Flat 4, Rose Apts, MG Road, Indore, MP', location: { type: 'Point', coordinates: [75.8512345, 22.7112345] }, paymentMode: 'after', ...extra
    };
};
const book = async (c, p, s, extra) => {
    const r = await http('POST', '/bookings', { token: c.token, body: bodyFor(p, s, extra) });
    assert.strictEqual(r.code, 201, JSON.stringify(r.body));
    return r.body.booking._id;
};
const patch = (who, id, body) => http('PATCH', `/bookings/${id}/status`, { token: who.token, body });
const put = (who, id, body) => http('PUT', `/bookings/${id}`, { token: who.token, body });
const otpStart = (p, id, otp) => http('POST', `/bookings/${id}/start`, { token: p.token, body: { otp } });
const otpEnd = (p, id, otp) => http('POST', `/bookings/${id}/complete`, { token: p.token, body: { otp } });
const start = async (p, id) => {
    await patch(p, id, { status: 'confirmed' });
    await patch(p, id, { status: 'on_the_way' });
    return otpStart(p, id, (await get(id)).startOTP);
};
const finish = async (p, id) => {
    await patch(p, id, { status: 'completed' });
    return otpEnd(p, id, (await get(id)).endOTP);
};
const proof = async (id, amount) => {
    const o = `order_${crypto.randomBytes(5).toString('hex')}`;
    const p = `pay_${o}`;
    await model('PaymentOrder').create({ orderId: o, amount, purpose: 'booking', bookingId: id });
    return { razorpay_order_id: o, razorpay_payment_id: p, bookingId: id, razorpay_signature: crypto.createHmac('sha256', 'dummy').update(`${o}|${p}`).digest('hex') };
};
const pay = async (id, amount) => http('POST', '/payment/verify', { body: await proof(id, amount) });
const payOrder = (c, id) => http('POST', '/payment/order', { token: c.token, body: { bookingId: id, purpose: 'booking' } });
const refused = (r, why) => assert.ok(r.code >= 400 && r.code < 500, `${why}: got ${r.code} ${JSON.stringify(r.body).slice(0, 120)}`);
const offered = async (p) => (await http('GET', '/bookings/provider', { token: p.token })).body;
/** Every socket message sent while `run` works. */
const emitted = async (run) => {
    const io = require('../config/socket').getIO();
    const proto = Object.getPrototypeOf(io.to('x'));
    const out = [];
    const [room, all] = [proto.emit, io.emit];
    proto.emit = function (name, data) { out.push({ name, data }); return room.apply(this, arguments); };
    io.emit = function (name, data) { out.push({ name, data }); return all.apply(this, arguments); };
    try { await run(); await wait(100); } finally { proto.emit = room; delete io.emit; if (io.emit !== all) io.emit = all; }
    return out;
};
const SORRY = { status: 'cancelled', cancellationReason: 'cannot come today sorry' };

const tests = {
    1: ['a job cannot start or finish without the real OTP', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s);
        await patch(p, id, { status: 'confirmed' });
        for (const otp of [null, undefined, '', 0, {}, ['']]) refused(await otpStart(p, id, otp), 'start');
        assert.strictEqual((await start(p, id)).code, 200);
        for (const otp of [null, undefined, '']) refused(await otpEnd(p, id, otp), 'complete');
        assert.strictEqual((await get(id)).status, 'started');
        assert.strictEqual((await finish(p, id)).code, 200);
        assert.strictEqual((await get(id)).status, 'completed');
        refused(await otpStart(p, await book(c, null, s), null), 'no partner yet');
    }],
    2: ['cancelling a paid booking refunds it once; a cancelled booking cannot be paid', async () => {
        const R = require('../services/BookingRefundService');
        const calls = [];
        let down = false;
        R.gateway.refund = async (paymentId, o) => { calls.push(o.amount); if (down) throw new Error('gateway down'); return { id: `rfnd_${paymentId}` }; };
        const c = await user(), p = await partner(), s = await service(p);
        const online = { paymentMode: 'now' };

        const a = await book(c, p, s, online);
        await patch(p, a, { status: 'confirmed' });
        const bill = (await get(a)).totalAmount;
        await pay(a, bill);
        refused(await payOrder(c, a), 'already paid');
        assert.strictEqual((await patch(p, a, SORRY)).code, 200);
        await wait(600);
        assert.deepStrictEqual(calls, [bill * 100]);
        assert.strictEqual((await get(a)).paymentStatus, 'refunded');
        await Promise.all([R.refundCancelledBooking(a), R.refundCancelledBooking(a), R.sweepRefunds()]);
        assert.strictEqual(calls.length, 1, 'refunded once');
        refused(await payOrder(c, a), 'cancelled');

        const b = await book(c, p, s, online);
        await pay(b, 500);
        down = true;
        await put(c, b, { status: 'cancelled' });
        await wait(600);
        assert.strictEqual((await get(b)).paymentStatus, 'paid', 'not called refunded until it is');
        down = false;
        await R.sweepRefunds();
        assert.strictEqual((await get(b)).paymentStatus, 'refunded', 'retried');

        const d = await book(c, p, s, online);
        const late = await proof(d, 700);
        await put(c, d, { status: 'cancelled' });
        await http('POST', '/payment/verify', { body: late });
        await wait(600);
        assert.strictEqual((await get(d)).paymentStatus, 'refunded', 'paid after cancelling');

        const before = calls.length;
        await put(c, await book(c, p, s), { status: 'cancelled' });
        await wait(300);
        assert.strictEqual(calls.length, before, 'unpaid: nothing to refund');
    }],
    3: ['extras the customer paid online reach the partner', async () => {
        for (const paidWhen of ['after', 'before']) {
            const c = await user(), p = await partner();
            const id = await book(c, p, await service(p), { paymentMode: 'now' });
            await patch(p, id, { status: 'confirmed' });
            if (paidWhen === 'before') await pay(id, (await get(id)).totalAmount);
            await start(p, id);
            await patch(p, id, { extraStatus: 'pending', extraCharges: [{ item: 'Part', amount: 500 }] });
            await patch(c, id, { extraStatus: 'approved' });
            await finish(p, id);
            const b = await get(id);
            if (paidWhen === 'after') await pay(id, b.totalAmount + 500);
            assert.strictEqual((await wallet(p.id)).availableBalance, b.providerPayout + (paidWhen === 'after' ? 500 : 0),
                paidWhen === 'after' ? 'extra credited' : 'an extra nobody paid for is not credited');
        }
    }],
    '3b': ['an online booking can be paid as soon as it is accepted, and extras approved later are paid on their own', async () => {
        let k = 0;
        newOrder = async (o) => ({ id: `order_pn${Date.now()}${k += 1}`, amount: o.amount, currency: o.currency });
        try {
            const due = async (c, id) => (await http('GET', '/bookings', { token: c.token })).body.find(b => b._id === id).payableOnline;
            const payDue = async (c, id) => {
                const o = await payOrder(c, id);
                assert.strictEqual(o.code, 200, JSON.stringify(o.body));
                const payId = `pay_${o.body.id}`;
                const body = { razorpay_order_id: o.body.id, razorpay_payment_id: payId, bookingId: id, razorpay_signature: crypto.createHmac('sha256', 'dummy').update(`${o.body.id}|${payId}`).digest('hex') };
                for (let i = 0; i < 2; i += 1) assert.strictEqual((await http('POST', '/payment/verify', { body })).code, 200);
                return o.body.amount / 100;
            };
            const { sweepHeldPayouts } = require('../services/HeldPayoutService');
            for (const when of ['before', 'after']) {
                const c = await user(), p = await partner(), id = await book(c, p, await service(p), { paymentMode: 'now' });
                assert.strictEqual(await due(c, id), 0, 'nothing to pay until it is accepted');
                told.length = 0;
                await patch(p, id, { status: 'confirmed' });
                assert.ok(told.some(m => m.userRole === 'user' && /Pay Now/.test(m.message) && m.data?.link === `/tracking?bookingId=${id}`), 'told to pay, with the page to do it on');
                const bill = (await get(id)).totalAmount;
                assert.strictEqual(await due(c, id), bill);
                assert.strictEqual(await payDue(c, id), bill);
                assert.strictEqual(await due(c, id), 0);
                refused(await payOrder(c, id), 'already paid');
                await start(p, id);
                await patch(p, id, { extraStatus: 'pending', extraCharges: [{ item: 'Part', amount: 500 }] });
                assert.strictEqual(await due(c, id), 0, 'not before the customer approves');
                await patch(c, id, { extraStatus: 'approved' });
                assert.strictEqual(await due(c, id), 500);
                if (when === 'before') assert.strictEqual(await payDue(c, id), 500);
                assert.strictEqual((await finish(p, id)).code, 200);
                const { providerPayout } = await get(id);
                if (when === 'after') {
                    assert.strictEqual((await wallet(p.id)).availableBalance, providerPayout);
                    assert.strictEqual(await payDue(c, id), 500);
                }
                assert.strictEqual(await due(c, id), 0); refused(await payOrder(c, id), 'all paid');
                await Promise.all([sweepHeldPayouts(), sweepHeldPayouts()]);
                assert.strictEqual((await wallet(p.id)).availableBalance, providerPayout + 500, `${when}: the partner gets the extra once`);
                const rows = await model('Wallet').Transaction.find({ providerId: p.id, title: /^Extra Charges/ }).lean();
                assert.deepStrictEqual(rows.map(r => r.amount), [500]);
            }
            const c = await user(), p = await partner(), cash = await book(c, p, await service(p));
            told.length = 0;
            await patch(p, cash, { status: 'confirmed' });
            assert.strictEqual(await due(c, cash), 0, 'a cash booking has nothing to pay online');
            assert.ok(!told.some(m => /Pay Now/.test(m.message)));
        } finally { newOrder = null; }
    }],
    '3c': ['the tracking page has a Pay Now button, and a cash bill offers no online payment', async () => {
        const page = (f) => require('fs').readFileSync(require('path').join(__dirname, '../../frontend/src/modules/user/pages', f), 'utf8');
        assert.match(page('LiveTracking.jsx'), /payableOnline > 0 && \([\s\S]{0,1800}onClick=\{handleRazorpayPayment\}[\s\S]{0,500}Pay Now/);
        assert.match(page('PostService.jsx'), /payableOnline > 0 && \(\s*<motion\.button[\s\S]{0,120}onClick=\{handleRazorpayPayment\}/);
    }],
    4: ['an Insta Work job settles once', async () => {
        for (const mode of ['cash', 'online']) {
            for (let i = 0; i < 4; i += 1) {
                const c = await user(), q = await partner();
                const orderId = `io${i}`, pid = `ip${i}`;
                const j = await model('InstaJob').create({
                    jobCode: `J${mode}${i}${Date.now()}`, customerId: c.id, providerId: q.id, supplyModel: 'partner', serviceId: new mongoose.Types.ObjectId(),
                    serviceName: 'H', pricingType: 'per_hour', rate: 200, bookedQuantity: 1, address: 'a', finalAmount: 200, status: 'CUSTOMER_CONFIRMED',
                    paymentMode: mode, ...(mode === 'online' ? { razorpayOrderId: orderId } : {})
                });
                const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: pid, order_id: orderId, amount: 20000 } } } });
                const signature = crypto.createHmac('sha256', 'dummy').update(`${orderId}|${pid}`).digest('hex');
                const tap = () => http('PATCH', `/insta/jobs/${j._id}/pay`, {
                    token: c.token, body: mode === 'online' ? { razorpay_order_id: orderId, razorpay_payment_id: pid, razorpay_signature: signature } : {}
                });
                const hook = () => http('POST', '/payment/webhook', { body: raw, headers: { 'x-razorpay-signature': crypto.createHmac('sha256', 'hook').update(raw).digest('hex') } });
                await Promise.all(mode === 'online' ? [tap(), hook(), hook()] : [tap(), tap(), tap()]);
                const w = await wallet(q.id);
                assert.deepStrictEqual([w.balance, w.availableBalance || 0], mode === 'online' ? [0, 180] : [-20, 0], mode);
                assert.strictEqual(await model('FinancialLedger').countDocuments({ provider: q.id }), 1, `${mode}: one ledger row`);
                const f = await model('InstaJob').findById(j._id).lean();
                assert.strictEqual(f.status, 'CLOSED');
                assert.ok(f.settlementSnapshot?.settledAt);
            }
        }
    }],
    5: ['kit money moves through one balance', async () => {
        const { applyKitWalletMovement } = require('../utils/kitWallet');
        const q = await partner({ providerCategory: 'sewak' });
        await model('Wallet').Wallet.create({ providerId: q.id, balance: 1000, availableBalance: 1000 });
        await applyKitWalletMovement({ providerId: q.id, amount: 100, direction: 'debit', ledgerType: 'KIT_EMI_DEDUCTION', title: 't' });
        let w = await wallet(q.id);
        assert.deepStrictEqual([w.balance, w.availableBalance], [900, 1000]);
        await applyKitWalletMovement({ providerId: q.id, amount: 300, direction: 'credit', ledgerType: 'KIT_REFUND', title: 't' });
        w = await wallet(q.id);
        assert.deepStrictEqual([w.balance, w.availableBalance], [1200, 1000]);
    }],
    6: ['finished or cancelled jobs stay that way; one cancellation, one penalty', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const a = await book(c, p, s);
        await patch(p, a, { status: 'confirmed' });
        await Promise.all([1, 2, 3].map(() => patch(p, a, SORRY)));
        refused(await patch(p, a, SORRY), 'cancel again');
        assert.deepStrictEqual([(await wallet(p.id)).balance, (await wallet(c.id)).balance], [-100, 50]);

        const b = await book(c, p, s);
        await start(p, b);
        await finish(p, b);
        for (const x of [SORRY, { status: 'pending' }, { status: 'confirmed' }, { status: 'on_the_way' }]) refused(await patch(p, b, x), `completed -> ${x.status}`);
        assert.strictEqual((await get(b)).status, 'completed');
        assert.strictEqual((await patch(p, b, { status: 'completed', paymentStatus: 'paid' })).code, 200, 'cash collection still works');

        const d = await book(c, p, s);
        await start(p, d);
        refused(await patch(p, d, { status: 'on_the_way' }), 'backwards');
        const e = await book(c, p, s);
        await patch(p, e, { status: 'confirmed' });
        refused(await patch(c, e, { status: 'on_the_way' }), 'customer moves it');
    }],
    7: ['only verified partners take new work; a suspended one may finish what they started', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        for (const status of ['pending', 'suspended', 'rejected']) {
            const x = await partner({ status });
            const id = await book(c, null, s);
            refused(await patch(x, id, { status: 'confirmed' }), `${status} accepts`);
            refused(await http('PATCH', `/bookings/${id}/propose-schedule`, { token: x.token, body: { date: day(9), time: '10:00' } }), 'propose');
            for (const [m, u, body] of [['POST', `/leads/${id}/unlock`], ['PATCH', '/insta/provider/toggle', { enabled: true }], ['POST', '/provider/withdraw', { amount: 500 }]]) {
                assert.strictEqual((await http(m, u, { token: x.token, body: body || {} })).code, 403, `${status} ${u}`);
            }
            assert.ok(!(await offered(x)).some(b => b._id === id), 'not offered');
        }
        const id = await book(c, p, s);
        await start(p, id);
        await model('Provider').updateOne({ _id: p.id }, { status: 'suspended' });
        assert.strictEqual((await finish(p, id)).code, 200);
    }],
    8: ['customer phone and exact address stay hidden until the partner accepts', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const open = await book(c, null, s), direct = await book(c, p, s);
        for (const id of [open, direct]) {
            const b = (await offered(p)).find(x => x._id === id);
            assert.ok(b, 'still offered');
            const t = JSON.stringify(b);
            assert.ok(!t.includes(c.mobile) && !t.includes('Flat 4') && !t.includes('75.8512345'), 'hidden before accepting');
            assert.ok(/Indore/.test(b.address), 'area still shown');
        }
        await patch(p, direct, { status: 'confirmed' });
        const b = (await offered(p)).find(x => x._id === direct);
        assert.ok(JSON.stringify(b).includes(c.mobile) && b.address.includes('Flat 4'), 'shown after accepting');
        assert.ok((await http('GET', '/bookings', { token: c.token })).body.find(x => x._id === open).address.includes('Flat 4'), 'customer sees their own');
        const src = fs.readFileSync(path.join(__dirname, '../controllers/bookingController.js'), 'utf8');
        assert.ok(!/address: booking\.address,\s+userName/.test(src) && !src.includes('<strong>Location:</strong> ${booking.address}'), 'live request and email too');
    }],
    9: ['open jobs go only to partners of that category', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const other = await model('Category').create({ name: `Plumbing ${n}` });
        const x = await partner({ vendorType: other._id });
        const id = await book(c, null, s);
        assert.ok(!(await offered(x)).some(b => b._id === id), 'plumber not offered it');
        refused(await patch(x, id, { status: 'confirmed' }), 'plumber accepts');
        assert.ok((await offered(p)).some(b => b._id === id), 'cleaner offered it');
        assert.strictEqual((await patch(p, id, { status: 'confirmed' })).code, 200);
    }],
    10: ['customers cannot take or lock a booking', async () => {
        const c = await user(), o = await user(), s = await service(await partner());
        const ways = [
            id => patch(o, id, { status: 'confirmed' }),
            id => patch(c, id, { status: 'confirmed' }),
            id => http('PATCH', `/bookings/${id}/counter-offer`, { token: o.token, body: { amount: 5 } }),
            id => http('PATCH', `/bookings/${id}/propose-schedule`, { token: o.token, body: { date: day(5), time: '10:00' } })
        ];
        for (const way of ways) {
            const id = await book(c, null, s);
            refused(await way(id), 'customer');
            const b = await get(id);
            assert.ok(!b.providerId && b.status === 'pending' && b.proposedSchedule?.status !== 'pending', 'booking untouched');
        }
    }],
    11: ['guessing is limited, and logins take text only', async () => {
        const c = await user(), p = await partner(), other = mob();
        const codes = async (f) => { const s = new Set(); for (let i = 0; i < 14; i += 1) s.add((await f(i)).code); return s; };
        assert.strictEqual((await http('POST', '/auth/login', { body: { identifier: { $ne: null }, password: 'Secret12' } })).code, 400);
        assert.strictEqual((await http('POST', '/provider/login', { body: { mobile: { $gt: '' }, password: 'Secret12' } })).code, 400);
        assert.strictEqual((await http('POST', '/auth/login', { body: { identifier: c.mobile, password: 'Secret12' } })).code, 200);
        assert.ok((await codes(i => http('POST', '/auth/login', { body: { identifier: c.mobile, password: `x${i}` } }))).has(429), 'login');
        assert.ok((await codes(i => http('POST', '/provider/login', { body: { mobile: p.mobile, password: `x${i}` } }))).has(429), 'partner login');
        assert.ok((await codes(i => http('POST', '/auth/verify-credentials', { body: { mobile: other, password: `x${i}` } }))).has(429), 'verify-credentials');
        const id = await book(c, p, await service(p));
        await patch(p, id, { status: 'confirmed' });
        await patch(p, id, { status: 'on_the_way' });
        const bad = (await get(id)).startOTP === '1111' ? '2222' : '1111';
        assert.ok((await codes(() => otpStart(p, id, bad))).has(429), 'job OTP');
    }],
    12: ['a password change ends old logins; switched-off staff are locked out', async () => {
        const c = await user();
        const login = (mobile, password) => http('POST', '/auth/login', { body: { identifier: mobile, password } });
        const profile = async (token) => (await http('GET', '/auth/profile', { token })).code;
        await wait(1100);
        const r = await http('PUT', '/auth/password', { token: c.token, body: { currentPassword: 'Secret12', newPassword: 'Secret34' } });
        assert.strictEqual(r.code, 200);
        assert.strictEqual(await profile(c.token), 401, 'old login ended');
        assert.strictEqual(await profile(r.body.token), 200, 'this device gets a new one');
        assert.strictEqual((await login(c.mobile, 'Secret34')).code, 200);

        const s = await user('supervisor');
        assert.strictEqual(await profile(s.token), 200);
        await model('Employee').create({ name: 's', employeeId: `E${n}`, ownCode: `E${n}`, email: `e${n}@t.co`, mobile: s.mobile, userId: s.id, role: 'supervisor', isActive: false });
        refused(await login(s.mobile, 'Secret12'), 'switched-off staff login');
        assert.strictEqual(await profile(s.token), 401);

        const e = await user('employee');
        await model('User').updateOne({ _id: e.id }, { isActive: false });
        refused(await login(e.mobile, 'Secret12'), 'inactive account login');
        assert.strictEqual(await profile(e.token), 401);
    }],
    13: ['a scrap listing belongs to its owner', async () => {
        const c = await user(), o = await user(), a = await user('admin');
        const id = (await http('POST', '/scrap', { token: c.token, body: { title: 'Fridge', address: { addressLine1: 'Secret lane' } } })).body.data._id;
        refused(await http('GET', `/scrap/${id}`, { token: o.token }), 'stranger reads');
        refused(await http('DELETE', `/scrap/${id}`, { token: o.token }), 'stranger deletes');
        assert.strictEqual((await http('GET', `/scrap/${id}`, { token: c.token })).code, 200);
        assert.strictEqual((await http('GET', `/scrap/${id}`, { token: a.token })).code, 200);
        assert.strictEqual((await http('DELETE', `/scrap/${id}`, { token: c.token })).code, 200);
    }],
    14: ['the coin wallet opens and shows the next expiry', async () => {
        const c = await user();
        let r = await http('GET', '/coins/wallet', { token: c.token });
        assert.strictEqual(r.code, 200);
        assert.strictEqual(r.body.nextExpiryDate, null);
        const w = await model('CoinWallet').findOne({ ownerId: c.id });
        const inDays = (k) => new Date(Date.now() + k * 864e5);
        for (const k of [9, 4, 40]) await model('CoinLot').create({ walletId: w._id, ownerId: c.id, coins: 5, remaining: 5, source: 'X', expiryDate: inDays(k) });
        r = await http('GET', '/coins/wallet', { token: c.token });
        assert.strictEqual(r.body.expiringSoon, 10);
        assert.strictEqual(new Date(r.body.nextExpiryDate).toDateString(), inDays(4).toDateString());
    }],
    15: ['admin Provider Subscriptions defines everything it uses, and asks the server for its filters', async () => {
        const s = fs.readFileSync(path.join(__dirname, '../../frontend/src/modules/admin/pages/AdminProviderSubscriptions.jsx'), 'utf8');
        for (const v of ['currentPage', 'providersTotal', 'serverStats']) assert.ok(new RegExp(`const \\[${v},`).test(s), `${v} is declared`);
        assert.ok(/const itemsPerPage =/.test(s));
        assert.ok(/subscription: filter/.test(s) && /page: currentPage/.test(s) && /providers\/stats/.test(s));
    }],
    16: ['an instalment is taken once however many servers run the job', async () => {
        const { runKitDueDeductions } = require('../cron/kitDuesJobs');
        const q = await partner({ providerCategory: 'sewak' });
        await model('Wallet').Wallet.create({ providerId: q.id, balance: 1000, availableBalance: 0 });
        const d = await model('KitDue').create({
            sewakId: q.id, orderId: new mongoose.Types.ObjectId(), categoryId: cat._id, totalDue: 500, balance: 500, paidSoFar: 0,
            frequency: 'weekly', instalmentAmount: 100, nextDeductionDate: new Date(Date.now() - 1000), status: 'active'
        });
        await Promise.all([1, 2, 3].map(() => runKitDueDeductions()));
        const f = await model('KitDue').findById(d._id);
        assert.deepStrictEqual([f.balance, f.paidSoFar, (await wallet(q.id)).balance], [400, 100, 900]);
    }],
    18: ['repeated taps make one booking', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const body = bodyFor(p, s);
        const count = () => model('Booking').countDocuments({ userId: c.id });
        const r = await Promise.all([1, 2, 3, 4].map(() => http('POST', '/bookings', { token: c.token, body })));
        assert.strictEqual(await count(), 1);
        assert.strictEqual(new Set(r.map(x => x.body.booking?._id)).size, 1, `every tap gets the same booking (${r.map(x => x.code)})`);
        await put(c, r[0].body.booking._id, { status: 'cancelled' });
        assert.strictEqual((await http('POST', '/bookings', { token: c.token, body })).code, 201, 'can book again after cancelling');
        assert.strictEqual(await count(), 2);

        const lead = await model('Lead').create({
            customer: c.id, categoryId: cat._id, location: { type: 'Point', coordinates: [75, 22] }, expiry: new Date(Date.now() + 1e8),
            status: 'fully_unlocked', unlockedProviders: [p.id]
        });
        await Promise.all([1, 2, 3].map(() => http('POST', `/leads/${lead._id}/booking`, { token: p.token, body: { price: 500, bookingDate: day(2), bookingTime: '10:00 AM' } })));
        assert.strictEqual(await model('Booking').countDocuments({ leadId: lead._id }), 1, 'one booking per lead');
    }],
    19: ['a time is proposed only on an open or own booking, and a cancelled one stays cancelled', async () => {
        const c = await user(), p = await partner(), q = await partner(), s = await service(p);
        const propose = (who, id) => http('PATCH', `/bookings/${id}/propose-schedule`, { token: who.token, body: { date: day(20), time: '15:00' } });
        const accept = (id) => http('PATCH', `/bookings/${id}/accept-schedule`, { token: c.token });
        const a = await book(c, p, s);
        refused(await propose(q, a), 'on someone else\'s booking');
        assert.strictEqual((await propose(p, a)).code, 200);
        await put(c, a, { status: 'cancelled' });
        refused(await accept(a), 'revive');
        assert.strictEqual((await get(a)).status, 'cancelled');
        const b = await book(c, null, s);
        assert.strictEqual((await propose(q, b)).code, 200);
        assert.strictEqual((await accept(b)).code, 200);
        const f = await get(b);
        assert.deepStrictEqual([f.status, String(f.providerId), f.bookingTime], ['confirmed', q.id, '15:00']);
    }],
    20: ['reviews are 1 to 5 stars, after the job', async () => {
        const c = await user(), p = await partner();
        const id = await book(c, p, await service(p));
        const rate = (rating) => http('POST', `/bookings/${id}/review`, { token: c.token, body: { rating } });
        refused(await rate(5), 'too early');
        await start(p, id);
        await finish(p, id);
        for (const r of [1000, 0, -3, 'x', null, 5.5]) refused(await rate(r), `rating ${r}`);
        assert.strictEqual((await rate(4)).code, 200);
        assert.strictEqual((await model('Provider').findById(p.id)).rating, 4);
    }],
    8.1: ['an Insta Work partner sees the phone and address only after accepting', async () => {
        const c = await user(), q = await partner();
        const j = await model('InstaJob').create({
            jobCode: `S${Date.now()}`, customerId: c.id, providerId: q.id, supplyModel: 'partner', serviceId: new mongoose.Types.ObjectId(), serviceName: 'H',
            pricingType: 'per_hour', rate: 200, bookedQuantity: 1, address: 'Flat 4, Rose Apts, MG Road, Indore, MP', addressDetails: { house: 'Flat 4', area: 'MG Road', city: 'Indore' },
            contactName: 'Asha', contactMobile: '9876543210', location: { type: 'Point', coordinates: [75.8512345, 22.7112345] }, status: 'PARTNER_SELECTED', assignedAt: new Date()
        });
        const seen = async () => JSON.stringify((await http('GET', '/insta/provider/jobs', { token: q.token })).body);
        const before = await seen();
        for (const s of [c.mobile, '9876543210', 'Flat 4', '75.8512345']) assert.ok(!before.includes(s), `${s} hidden`);
        assert.ok(before.includes('Indore'));
        assert.strictEqual((await http('PATCH', `/insta/provider/jobs/${j._id}/accept`, { token: q.token })).code, 200);
        const after = await seen();
        assert.ok(after.includes('9876543210') && after.includes('Flat 4'));
    }],
    4.1: ['tips and penalties do not overwrite other wallet changes made at the same moment', async () => {
        const { creditTip } = require('../controllers/tipController');
        const c = await user(), p = await partner(), s = await service(p);
        const ids = [];
        for (let i = 0; i < 5; i += 1) { const id = await book(c, p, s); await patch(p, id, { status: 'confirmed' }); ids.push(id); }
        const full = await model('Booking').findById(ids[0]);
        await Promise.all([
            ...ids.map(id => patch(p, id, SORRY)),
            ...[1, 2, 3, 4, 5].map(i => creditTip({ booking: full, amount: 10, customerId: c.id, orderId: `t${i}${n}`, paymentId: `tp${i}${n}`, triggerPoint: 'post_payment' }))
        ]);
        const w = await wallet(p.id);
        assert.deepStrictEqual([w.balance, w.availableBalance, (await wallet(c.id)).balance], [-500, 50, 250]);
    }],
    21: ['a coupon is used only as often as allowed, and comes back when the booking is cancelled', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const code = `ONE${n}`;
        const used = async () => (await model('Coupon').findOne({ code })).usageCount;
        await model('Coupon').create({ code, discount: '50%', expiryDate: new Date(Date.now() + 864e5), maxUsage: 1 });
        const r = await Promise.all([1, 2, 3, 4].map(() => http('POST', '/bookings', { token: c.token, body: bodyFor(p, s, { couponCode: code }) })));
        const made = r.filter(x => x.body.booking?.couponDiscount > 0);
        assert.strictEqual(made.length, 1, `one discount (${r.map(x => x.code)})`);
        for (const x of r) if (!made.includes(x)) refused(x, 'the others are told, not charged full price unasked');
        assert.strictEqual(await used(), 1);
        await Promise.all([1, 2].map(() => put(c, made[0].body.booking._id, { status: 'cancelled' })));
        await wait(500);
        assert.strictEqual(await used(), 0, 'returned once');
        assert.ok((await http('POST', '/bookings', { token: c.token, body: bodyFor(p, s, { couponCode: code, address: '' }) })).code >= 400, 'no address');
        assert.strictEqual(await used(), 0, 'a refused booking does not use it up');
    }],
    22: ['an account with money owed, money due or work open cannot be deleted', async () => {
        const del = (who) => http('DELETE', '/auth/profile', { token: who.token });
        const W = model('Wallet').Wallet;
        for (const w of [{ balance: -1200, availableBalance: 0 }, { balance: 0, availableBalance: 900 }]) {
            const p = await partner();
            await W.create({ providerId: p.id, ...w });
            refused(await del(p), JSON.stringify(w));
            assert.ok(await model('Provider').findById(p.id));
        }
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s);
        await patch(p, id, { status: 'confirmed' });
        refused(await del(c), 'customer with a job on');
        refused(await del(p), 'partner with a job on');
        await start(p, id);
        await finish(p, id);
        await patch(p, id, { status: 'completed', paymentStatus: 'paid' });
        assert.strictEqual((await del(c)).code, 200, 'customer, once it is done');
        const q = await partner();
        assert.strictEqual((await del(q)).code, 200, 'partner with nothing open');
    }],
    23: ['bookings need a real future time, whole quantities and services that exist', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const item = (x) => ({ items: [{ id: String(s._id), qty: 1, ...x }] });
        const bad = {
            past: { bookingDate: '2020-01-01' }, junk: { bookingDate: 'hello', bookingTime: 'zz' }, 'no such day': { bookingDate: `${new Date().getFullYear() + 1}-02-31` },
            'bad time': { bookingTime: '25:00' }, 'far future': { bookingDate: '2999-01-01' }, 'qty 0.01': item({ qty: 0.01 }), 'qty -1': item({ qty: -1 }), 'qty 1e12': item({ qty: 1e12 }),
            invented: { items: [{ id: 'custom-1', qty: 1, price: 1 }], serviceId: 'custom-1' }, 'invented, no items': { items: [], serviceId: 'DEMO-ID' }, 'offer 0': { customerOffer: 0 }, 'no address': { address: '' }
        };
        for (const [why, x] of Object.entries(bad)) refused(await http('POST', '/bookings', { token: c.token, body: bodyFor(p, s, x) }), why);
        for (const x of [{ bookingDate: 'ASAP', bookingTime: 'ASAP' }, { bookingTime: '09:00 AM' }, { bookingTime: '18:30' }]) await book(c, p, s, x);
        const id = await book(c, p, s);
        refused(await put(c, id, { bookingDate: '2020-01-01', bookingTime: '10:00' }), 'reschedule to the past');
        refused(await put(c, id, { bookingTime: 'nonsense' }), 'reschedule to nonsense');
        assert.strictEqual((await put(c, id, { bookingDate: day(9), bookingTime: '11:00' })).code, 200);
        await start(p, id);
        refused(await put(c, id, { bookingDate: day(10), bookingTime: '11:00' }), 'reschedule a started job');
    }],
    24: ['customer screens say so when the server cannot be reached', async () => {
        const page = (f) => fs.readFileSync(path.join(__dirname, '../../frontend/src/modules/user/pages', f), 'utf8');
        for (const f of ['ServiceHistory.jsx', 'Wallet.jsx', 'LiveTracking.jsx']) assert.ok(/<LoadError/.test(page(f)) && /setLoadFailed\(true\)/.test(page(f)), f);
    }],
    25: ['an expired login ends only itself', async () => {
        const src = fs.readFileSync(path.join(__dirname, '../../frontend/src/lib/api.js'), 'utf8');
        const fn = src.slice(src.indexOf('response.status === 401'));
        assert.ok(/endSessionOf\(/.test(fn) && !/localStorage\.removeItem\("rozsewa_auth/.test(fn));
    }],
    26: ['referral codes are looked up without an error', async () => {
        const look = (code) => http('GET', `/public/verify-referral/${code}`);
        assert.strictEqual((await look('NOPE')).code, 404);
        await model('Employee').create({ name: 'Field Person', employeeId: `REMP${n}`, ownCode: `REMP${n}`, email: `r${n}@t.co`, mobile: mob() });
        const r = await look(`remp${n - 1}`);
        assert.deepStrictEqual([r.code, r.body.name, r.body.type], [200, 'Field Person', 'employee']);
    }],
    27: ['an admin can switch a Bazaar category off and on again', async () => {
        const a = await user('admin'), c = await user();
        const id = String((await model('BazaarCategory').create({ name: `Cat ${n}` }))._id);
        const has = async (url, who) => (await http('GET', url, { token: who.token })).body.data?.some(x => x._id === id);
        assert.strictEqual((await http('PUT', `/bazaar/admin/categories/${id}`, { token: a.token, body: { isActive: false } })).code, 200);
        assert.strictEqual(await has('/bazaar/categories', c), false, 'customers no longer see it');
        assert.strictEqual(await has('/bazaar/admin/categories', a), true, 'the admin still does, to switch it back on');
        refused(await http('GET', '/bazaar/admin/categories', { token: c.token }), 'customer');
        const src = fs.readFileSync(path.join(__dirname, '../../frontend/src/modules/admin/pages/AdminBazaar.jsx'), 'utf8');
        assert.ok(/const handleToggleActive = /.test(src) && /\/bazaar\/admin\/categories'\)/.test(src));
    }],
    28: ['Insta Work commission is recorded', async () => {
        const c = await user(), q = await partner();
        const j = await model('InstaJob').create({
            jobCode: `C${Date.now()}`, customerId: c.id, providerId: q.id, supplyModel: 'partner', serviceId: new mongoose.Types.ObjectId(), serviceName: 'H', pricingType: 'per_hour',
            rate: 200, bookedQuantity: 1, address: 'a', finalAmount: 200, status: 'CUSTOMER_CONFIRMED', paymentMode: 'cash'
        });
        assert.strictEqual((await http('PATCH', `/insta/jobs/${j._id}/pay`, { token: c.token, body: {} })).code, 200);
        const l = await model('CommissionLog').findOne({ provider: q.id }).lean();
        assert.deepStrictEqual([l?.platformEarnings, l?.providerEarnings, String(l?.instaJob)], [20, 180, String(j._id)]);
        await assert.rejects(model('CommissionLog').create({ provider: q.id, appliedRule: 'x', appliedPercentage: 1, platformEarnings: 1, providerEarnings: 1, triggerEvent: 'BOOKING_COMPLETED' }), 'a row still has to belong to some job');
    }],
    C1: ['a staff member without a permission is told so, not signed out', async () => {
        const a = await user('supervisor'), e = await user('employee'), c = await user(), p = await partner(), s = await service(p);
        for (const who of [a, e]) assert.strictEqual((await http('GET', '/admin/withdrawals?limit=1', { token: who.token })).code, 403);
        assert.strictEqual((await http('GET', '/admin/stats', {})).code, 401, 'no login is still 401');
        assert.strictEqual((await http('POST', '/complaints', { token: (await user()).token, body: { bookingId: await book(c, p, s), issueType: 'Other', description: 'x' } })).code, 403);
        assert.strictEqual((await http('POST', '/admin/verify-pin', { token: (await user('superadmin')).token, body: { pin: '0000' } })).code, 403, 'wrong PIN');
    }],
    C2: ['an employee dashboard shows their own work, not the platform', async () => {
        const c = await user(), p = await partner(), s = await service(p); await book(c, p, s);
        const e = await user('employee');
        const r = await http('GET', '/admin/stats', { token: e.token });
        assert.strictEqual(r.code, 200); assert.strictEqual(r.body.totalBookings || 0, 0); assert.strictEqual(r.body.totalUsers, 0);
        assert.ok(Array.isArray(r.body.recentBookings));
    }],
    C3: ['training does not lift a suspension', async () => {
        const c = await model('TrainingCenter').create({ name: 'T', cities: ['Indore'], categories: [cat._id] });
        const t = await model('Trainer').create({ name: 'T', mobile: mob(), password: 'Secret12', trainingCenter: c._id, categories: [cat._id] });
        const k = await partner({ providerCategory: 'sewak', status: 'suspended', isOnline: false }); const h = { token: sign(t._id) };
        const r = await http('GET', `/training-panel/${k.id}`, h); assert.strictEqual(r.code, 200);
        for (const v of r.body.record.itemVerifications) await http('PUT', `/training-panel/${k.id}/verify-item`, { ...h, body: { itemId: v.itemId, verified: true } });
        for (const v of r.body.record.trainingTopics) await http('PUT', `/training-panel/${k.id}/topic`, { ...h, body: { topicKey: v.key, covered: true } });
        refused(await http('POST', `/training-panel/${k.id}/complete`, { ...h, body: {} }), 'complete');
        assert.strictEqual((await model('Provider').findById(k.id)).status, 'suspended');
        await model('Provider').updateOne({ _id: k.id }, { status: 'pending' });
        assert.strictEqual((await http('POST', `/training-panel/${k.id}/complete`, { ...h, body: {} })).code, 200);
        assert.strictEqual((await model('Provider').findById(k.id)).status, 'verified', 'and works for everyone else');
    }],
    C4: ['sending KYC again does not lift a suspension', async () => {
        for (const [before, after] of [['suspended', 'suspended'], ['rejected', 'pending']]) {
            const p = await partner(); await model('Provider').updateOne({ _id: p.id }, { status: before, kycStatus: 'rejected', documents: [{ id: 'live_video', url: 'x', status: 'pending' }] });
            assert.strictEqual((await http('POST', '/provider/submit-kyc', { token: p.token, body: {} })).code, 200);
            assert.strictEqual((await model('Provider').findById(p.id)).status, after);
        }
    }],
    C5: ['only Sewaks take Sewak requests, and only with the training the service needs', async () => {
        const G = await model('Category').create({ name: 'Gated', services: [{ name: 'Spa', basePrice: 500, skillSessionRequired: true }, { name: 'Trim', basePrice: 200 }] });
        const c = await user(), free = { vendorType: G._id, is24x7: true }, sw = { ...free, providerCategory: 'sewak' };
        const pro = await partner(free), raw = await partner(sw);
        const ok = await partner({ ...sw, skillCertifications: [{ categoryId: G._id, serviceKey: 'spa', serviceName: 'Spa' }] });
        const ask = async (i) => book(c, null, G.services[i], { requiredProviderCategory: 'sewak', serviceName: `${G.services[i].name} (Standard Service)` });
        const spa = await ask(0), trim = await ask(1); const sees = async (p, id) => (await offered(p)).some(b => b._id === id);
        refused(await patch(pro, trim, { status: 'confirmed' }), 'a partner');
        assert.strictEqual(await sees(raw, spa), false, 'not offered without training'); assert.strictEqual(await sees(raw, trim), true, 'other services are'); assert.strictEqual(await sees(ok, spa), true);
        const r = await patch(raw, spa, { status: 'confirmed' }); refused(r, 'untrained'); assert.ok(/Skill Session/.test(r.body.message));
        assert.strictEqual((await patch(ok, spa, { status: 'confirmed' })).code, 200); assert.strictEqual((await patch(raw, trim, { status: 'confirmed' })).code, 200);
    }],
    C5b: ['a Sewak is offered, told of and takes jobs only for the services they chose', async () => {
        const G = await model('Category').create({ name: 'Chosen', services: [{ name: 'Haircut', basePrice: 200 }, { name: 'Facial', basePrice: 300 }, { name: 'Spa', basePrice: 500, skillSessionRequired: true }],
            combos: [{ name: 'Glow', services: ['Haircut', 'Facial'], sewakPrice: 450 }] });
        const c = await user(), sw = { vendorType: G._id, is24x7: true, isOnline: true, providerCategory: 'sewak' };
        const hair = await partner({ ...sw, subServices: ['Haircut'] }), both = await partner({ ...sw, subServices: ['haircut', 'Facial'] });
        // Older accounts hold catalog ids, or nothing (which means the whole category).
        const byId = await partner({ ...sw, subServices: [String(G.services[1]._id)] }), none = await partner(sw);
        const all = { hair, both, byId, none };
        const ask = async (item, serviceName) => { told.length = 0; const id = await book(c, null, item, { requiredProviderCategory: 'sewak', serviceName }); await wait(300); return id; };
        const toldOf = (id) => Object.keys(all).filter(k => told.some(m => String(m.bookingId) === String(id) && m.userRole === 'provider' && String(m.userId) === all[k].id));
        const seenBy = async (id) => { const out = []; for (const k of Object.keys(all)) if ((await offered(all[k])).some(b => b._id === id)) out.push(k); return out; };
        for (const [item, name, want] of [
            [G.services[0], 'Haircut (Standard Rate)', ['hair', 'both', 'none']],
            [G.services[1], 'Facial (Standard Service)', ['both', 'byId', 'none']],
            [G.services[0], 'Haircut (Standard Rate), Facial (Standard Rate)', ['both', 'none']],
            [G.combos[0], 'Glow (Combo Offer)', ['both', 'none']],
            [G.services[0], 'Haircut (Standard Rate), Spa (Standard Rate)', []]
        ]) {
            const id = await ask(item, name);
            assert.deepStrictEqual(await seenBy(id), want, `${name}: on the list of ${await seenBy(id)}`);
            assert.deepStrictEqual(toldOf(id), want, `${name}: told ${toldOf(id)}`);
        }
        const facial = await ask(G.services[1], 'Facial (Standard Rate)');
        const r = await patch(hair, facial, { status: 'confirmed' }); refused(r, 'not chosen'); assert.ok(/Facial/.test(r.body.message), r.body.message);
        refused(await http('PATCH', `/bookings/${facial}/propose-schedule`, { token: hair.token, body: { date: day(9), time: '10:00' } }), 'a new time for one not chosen');
        assert.strictEqual((await patch(both, facial, { status: 'confirmed' })).code, 200);
    }],
    C7: ['an account needs a password of its own and a verified number', async () => {
        const base = { ownerName: 'A', shopName: 'A Shop', vendorType: cat._id, address: 'A', city: 'Indore', state: 'MP' };
        const proveNumber = async (m) => { await model('OTP').create({ mobile: m, otp: '482913' }); assert.strictEqual((await http('POST', '/auth/verify-otp', { body: { mobile: m, otp: '482913' } })).code, 200); };
        for (const [url, extra] of [['/auth/register', { name: 'Asha' }], ['/provider/register', base], ['/provider/register-sewak', base]]) {
            const m = mob(); const send = (b) => http('POST', url, { body: { ...extra, mobile: m, password: 'Secret12', ...b } });
            const r = await send(); assert.strictEqual(r.code, 403, url); assert.strictEqual(r.body.code, 'MOBILE_NOT_VERIFIED');
            await proveNumber(m); refused(await send({ password: undefined }), `${url} no password`); refused(await send({ password: '123' }), `${url} short password`);
            const ok = await send(); assert.strictEqual(ok.code, 201, `${url} ${JSON.stringify(ok.body).slice(0, 120)}`);
        }
        const c = await user(), n = mob(); const change = () => http('PUT', '/auth/profile', { token: c.token, body: { mobile: n } });
        const r = await change(); assert.strictEqual(r.code, 403); assert.strictEqual(r.body.code, 'MOBILE_NOT_VERIFIED');
        await proveNumber(n); assert.strictEqual((await change()).code, 200);
        assert.strictEqual((await http('PUT', '/auth/profile', { token: c.token, body: { name: 'New Name', mobile: n } })).code, 200, 'same number needs nothing');
    }],
    C9: ['wallet money pays for a booking, comes back if it is cancelled, and the partner is paid in full', async () => {
        const give = (c, n) => model('Wallet').Wallet.updateOne({ userId: c.id }, { $set: { balance: n } }, { upsert: true });
        const c = await user(), p = await partner(), s = await service(p); await give(c, 150);
        assert.strictEqual((await http('GET', '/wallet', { token: c.token })).body.usableAtCheckout, true);
        const id = await book(c, p, s, { useWallet: true }); let b = await get(id); const full = 1000 + b.travelCharge.amount;
        assert.strictEqual(b.walletPaid, 150); assert.strictEqual(b.totalAmount, full - 150); assert.strictEqual((await wallet(c.id)).balance, 0);
        await put(c, id, { status: 'cancelled' }); await put(c, id, { status: 'cancelled' }); await wait(500);
        assert.strictEqual((await wallet(c.id)).balance, 150, 'back once');
        const two = await book(c, p, s, { useWallet: true }); await start(p, two); assert.strictEqual((await finish(p, two)).code, 200); b = await get(two);
        assert.strictEqual(b.adminCommission, 100); assert.strictEqual(b.providerPayout, full - 100);
        assert.deepStrictEqual([(await wallet(p.id)).balance, (await wallet(p.id)).availableBalance], [0, 50], 'cash: the 150 RozSewa holds less 100 commission, free to withdraw');
        assert.strictEqual((await wallet(c.id)).balance, 0);
        const q = await partner(), sq = await service(q); await give(c, 150); const on = await book(c, q, sq, { useWallet: true, paymentMode: 'now' }); await patch(q, on, { status: 'confirmed' });
        await pay(on, (await get(on)).totalAmount); await patch(q, on, { status: 'on_the_way' }); await otpStart(q, on, (await get(on)).startOTP); await finish(q, on);
        assert.strictEqual((await wallet(q.id)).availableBalance, full - 100, 'online');
        await give(c, 150); const race = await Promise.all([0, 1, 2].map(() => http('POST', '/bookings', { token: c.token, body: bodyFor(q, sq, { useWallet: true }) })));
        assert.strictEqual((await wallet(c.id)).balance, 0); assert.strictEqual((await model('Booking').find({ _id: { $in: race.map(r => r.body.booking._id) } })).reduce((n2, x) => n2 + (x.walletPaid || 0), 0), 150, 'spent once');
        assert.strictEqual((await get(await book(c, q, sq))).walletPaid, 0, 'only when asked');
        const bar = await user(); await give(bar, 60); const of = await book(bar, q, sq, { useWallet: true, customerOffer: 700 }); await patch(q, of, { offerDecision: 'counter', counterAmount: 800 });
        assert.strictEqual((await get(of)).partnerCounterTotal, 800 + b.travelCharge.amount - 60);
        await put(bar, of, { counterDecision: 'reject' }); await wait(500); assert.strictEqual((await wallet(bar.id)).balance, 60);
    }],
    C30: ['a job paid wholly from the customer\'s wallet: the partner can withdraw their share and has nothing to collect', async () => {
        const give = (c, n) => model('Wallet').Wallet.updateOne({ userId: c.id }, { $set: { balance: n } }, { upsert: true });
        const both = async (q) => { const w = await wallet(q.id); return [w.balance, w.availableBalance || 0]; };
        const atShop = { useWallet: true, serviceLocation: 'shop' };
        for (const paymentMode of ['after', 'now']) {
            const c = await user(), p = await partner(), s = await service(p); await give(c, 5000);
            let id; const out = await emitted(async () => { id = await book(c, p, s, { ...atShop, paymentMode }); });
            let b = await get(id); assert.strictEqual(b.totalAmount, 0, paymentMode);
            const d = out.find(e => e.name === 'NEW_BOOKING_REQUEST' && e.data).data;
            assert.deepStrictEqual([d.amount, d.walletPaid, d.coinDiscount, d.offerSubsidy], [0, b.walletPaid, 0, 0]);
            await start(p, id); assert.strictEqual((await finish(p, id)).code, 200); b = await get(id);
            assert.strictEqual(b.paymentStatus, 'paid', `${paymentMode}: nothing to collect`);
            assert.deepStrictEqual(await both(p), [0, b.providerPayout], paymentMode);
        }
        // Small wallet part: set against the commission first, the rest stays due.
        const c = await user(), p = await partner(), s = await service(p); await give(c, 30);
        const id = await book(c, p, s, atShop); await start(p, id); await finish(p, id);
        assert.deepStrictEqual(await both(p), [-70, 0]); assert.strictEqual((await get(id)).paymentStatus, 'pending', 'cash is still to be collected');
        // Extras are still collected in cash, so that job is not closed as paid.
        const e = await user(), q = await partner(), sq = await service(q); await give(e, 5000);
        const x = await book(e, q, sq, atShop); await start(q, x);
        await model('Booking').updateOne({ _id: x }, { $set: { extraStatus: 'approved', extraCharges: [{ item: 'Pipe', amount: 200, status: 'approved' }] } });
        await finish(q, x); const bx = await get(x);
        assert.strictEqual(bx.paymentStatus, 'pending'); assert.deepStrictEqual(await both(q), [0, bx.providerPayout]);
        // Meant to be online, collected in cash instead: the same split.
        const r = await partner(), sr = await service(r); await give(e, 400);
        const y = await book(e, r, sr, { ...atShop, paymentMode: 'now' }); await start(r, y); await finish(r, y);
        await patch(r, y, { status: 'completed', paymentStatus: 'paid', paymentMode: 'after' }); await wait(400);
        assert.deepStrictEqual(await both(r), [0, 300]);
        const rows = await model('FinancialLedger').find({ booking: y }).lean(); assert.strictEqual(rows.reduce((n, l) => n + l.amount, 0), 300);
    }],
    C31: ['a finished job is told with its own calm push, not the new-job alarm', async () => {
        const c = await user(), p = await partner(), s = await service(p), id = await book(c, p, s, { serviceLocation: 'shop' }); await start(p, id);
        await model('Booking').updateOne({ _id: id }, { $set: { staffId: new mongoose.Types.ObjectId() } });
        told.length = 0; sent.length = 0; assert.strictEqual((await finish(p, id)).code, 200); await wait(300);
        const done = told.filter(m => /Completed/.test(m.title));
        assert.deepStrictEqual(done.map(m => [m.userRole, m.type, m.push]), [
            ['provider', 'booking', { type: 'booking_completed', link: '/provider/bookings' }],
            ['user', 'booking', { type: 'booking_completed', link: '/my-bookings' }]
        ]);
        assert.strictEqual(sent.find(m => /Completed by Sewak/.test(m.title)).data.type, 'booking_completed');
        assert.ok(![...told.map(m => m.push?.type || m.type), ...sent.map(m => m.data?.type)].includes('booking'), 'nothing rings as a new job');
    }],
    C13: ['a verified partner does not change trade by themself', async () => {
        const other = await model('Category').create({ name: 'Other trade' }); const p = await partner({ subServices: ['Deep Clean'] });
        refused(await http('PUT', '/provider/profile', { token: p.token, body: { category: other._id } }), 'change');
        assert.strictEqual((await http('PUT', '/provider/profile', { token: p.token, body: { ownerName: 'Ravi', category: { _id: cat._id, name: 'Cleaning' } } })).code, 200, 'sending back the same one is fine');
        const n2 = await model('Provider').findById(p.id).lean(); assert.strictEqual(String(n2.vendorType), String(cat._id)); assert.strictEqual(n2.subServices.length, 1);
    }],
    C14: ['a Skill Session is booked once, ahead of time, and marked on its day', async () => {
        const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(d => ({ day: d, startTime: '10:00', endTime: '18:00' }));
        const G = await model('Category').create({ name: 'Skills', services: [{ name: 'Spa', basePrice: 500, skillSessionRequired: true }] });
        const tc = await model('TrainingCenter').create({ name: 'S', cities: ['Indore'], categories: [G._id], availability: days }); const t = await model('Trainer').create({ name: 'S', mobile: mob(), password: 'Secret12', trainingCenter: tc._id, categories: [G._id], availability: days });
        const k = await partner({ providerCategory: 'sewak', vendorType: G._id, subServices: ['Spa'] }); const ask = (d) => http('POST', '/skill-sessions/book', { token: k.token, body: { serviceName: 'Spa', preferredDate: d, preferredTimeOfDay: 'morning' } });
        refused(await ask('2020-01-06'), 'past');
        const all = await Promise.all([1, 2, 3].map(() => ask(day(2)))); assert.strictEqual(all.filter(r => r.code === 201).length, 1, all.map(r => r.code).join());
        const id = all.find(r => r.code === 201).body._id; const mark = () => http('PUT', `/trainer/sessions/${id}/attendance`, { token: sign(t._id), body: { attendance: 'present' } });
        refused(await mark(), 'before the day'); await model('SkillSession').updateOne({ _id: id }, { scheduledDate: day(0) }); assert.strictEqual((await mark()).code, 200);
    }],
    C15: ['a coupon must make sense', async () => {
        const a = await user('admin'); const make = (b) => http('POST', '/admin/coupons', { token: a.token, body: { code: `K${++n}`, discount: '10%', expiryDate: day(5), maxUsage: 5, ...b } });
        for (const b of [{ discount: 'abc' }, { discount: '-50' }, { discount: '500%' }, { discount: '0' }, { expiryDate: '2020-01-01' }, { expiryDate: 'soon' }, { maxUsage: 0 }, { code: undefined }, { code: '  ' }]) refused(await make(b), JSON.stringify(b));
        for (const b of [{}, { discount: '₹100' }, { discount: '100' }, { discount: '12.5%' }, { expiryDate: day(0) }]) assert.strictEqual((await make(b)).code, 201, JSON.stringify(b));
    }],
    C17: ['tickets without a login are limited and land in nobody else\'s list', async () => {
        const p = await partner(); const send = (b = {}) => http('POST', '/support/public-tickets', { body: { subject: 'Help', description: 'cannot log in', name: 'P', mobile: p.mobile, ...b } });
        refused(await send({ subject: '' }), 'empty'); assert.strictEqual((await send()).code, 201);
        assert.strictEqual((await http('GET', '/support/tickets', { token: p.token })).body.length, 0);
        const codes = []; for (let i = 0; i < 8; i += 1) codes.push((await send()).code); assert.ok(codes.includes(429), codes.join());
    }],
    C18: ['admins hear about a complaint, and it names the booking at once', async () => {
        await user('admin'); const c = await user(), p = await partner(), s = await service(p); const id = await book(c, p, s); sent.length = 0;
        const r = await http('POST', '/complaints', { token: c.token, body: { bookingId: id, issueType: 'Other', description: 'late' } });
        assert.strictEqual(r.code, 201); assert.strictEqual(r.body.bookingId.serviceName, 'Deep Clean'); await wait(200); assert.ok(sent.some(x => /complaint/i.test(x.title)));
    }],
    C19: ['a form filled in wrongly gets a plain answer', async () => {
        const c = await user(), d = await user(), p = await partner(); const dEmail = (await model('User').findById(d.id)).email;
        for (const [m, url, who, body] of [['PUT', '/auth/profile', c, { email: dEmail }], ['PUT', '/auth/profile', c, { email: 'nope' }], ['POST', '/support/tickets', c, {}], ['POST', '/provider/staff', p, {}], ['POST', '/auth/addresses', c, {}],
            ['POST', '/auth/addresses', c, { label: 'H', address: 'MG Road', location: { type: 'Point', coordinates: [999, 999] } }], ['POST', '/complaints', c, { bookingId: 'abc', issueType: 'Other', description: 'x' }]]) {
            const r = await http(m, url, { token: who.token, body }); assert.strictEqual(r.code, 400, `${url} ${JSON.stringify(body)} ${r.code}`); assert.ok(!/E11000|validation failed|Cast to/.test(r.body.message), r.body.message);
        }
    }],
    C22: ['people behind the web server are told apart', async () => {
        const ip = (x) => ({ 'X-Forwarded-For': x }); const ask = (x) => http('POST', '/verify/pan', { body: {}, headers: ip(x) });
        for (let i = 0; i < 13; i += 1) await ask('203.0.113.5');
        assert.strictEqual((await ask('203.0.113.5')).code, 429); assert.notStrictEqual((await ask('203.0.113.6')).code, 429);
    }],
    B29: ['an open request bills the travel charge shown at checkout, and none for a shop visit', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, null, s);
        const asked = await get(id);
        assert.strictEqual(asked.totalAmount, 1000 + asked.travelCharge.amount, 'in the total from the start');
        assert.strictEqual((await patch(p, id, { status: 'confirmed' })).code, 200);
        const b = await get(id);
        assert.ok(b.travelCharge.amount > 0);
        assert.strictEqual(b.totalAmount, 1000 + b.travelCharge.amount, 'billed once after accepting');

        const far = await partner({ location: { type: 'Point', coordinates: [75.95, 22.71] } });
        const two = await book(c, null, s);
        assert.strictEqual((await patch(far, two, { status: 'confirmed' })).code, 200);
        const t = await get(two);
        assert.ok(t.travelCharge.amount > b.travelCharge.amount, 'further away costs more');
        assert.strictEqual(t.totalAmount, 1000 + t.travelCharge.amount, 'the real distance replaces the estimate');

        const offer = await book(c, null, s, { customerOffer: 700 });
        await patch(far, offer, { offerDecision: 'counter', counterAmount: 800 });
        const quoted = (await get(offer)).partnerCounterTotal;
        assert.strictEqual(quoted, 800 + t.travelCharge.amount);
        assert.strictEqual((await put(c, offer, { counterDecision: 'accept' })).code, 200);
        assert.strictEqual((await get(offer)).totalAmount, quoted, 'billed what was quoted');

        const shop = await book(c, null, s, { serviceLocation: 'shop', address: 'Shop Address (Customer Visits)', location: { type: 'Point', coordinates: [0, 0] } });
        assert.strictEqual((await patch(p, shop, { status: 'confirmed' })).code, 200);
        assert.strictEqual((await get(shop)).totalAmount, 1000, 'nobody travels to a shop visit but the customer');
    }],
    29: ['admins are told about a new partner offer', async () => {
        await user('admin');
        const p = await partner();
        sent.length = 0;
        assert.strictEqual((await http('POST', '/provider/offers', { token: p.token, body: { title: 'Diwali', type: 'percentage', value: 10, expiry: day(9) } })).code, 201);
        assert.ok(sent.some(x => x.title === 'New Offer Request'));
    }],
    B3: ['a cancelled request is withdrawn from the partner, who cannot accept it', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s);
        const out = await emitted(() => put(c, id, { status: 'cancelled' }));
        assert.ok(out.some(e => e.name === 'BOOKING_TAKEN' && e.data.bookingId === String(id)), 'withdrawn');
        assert.strictEqual((await patch(p, id, { status: 'confirmed' })).code, 409);
    }],
    B7: ['a partner is told when the customer moves a confirmed booking', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s);
        await patch(p, id, { status: 'confirmed' });
        await model('Booking').updateOne({ _id: id }, { remindersSent: [60] });
        told.length = 0;
        assert.strictEqual((await put(c, id, { bookingDate: day(8), bookingTime: '15:00' })).code, 200);
        const m = told.find(x => String(x.userId) === p.id);
        assert.ok(m && m.message.includes('15:00'), 'partner told the new time');
        assert.strictEqual((await get(id)).remindersSent.length, 0, 'reminders go out again for the new time');
        told.length = 0;
        await put(c, id, { bookingDate: day(8), bookingTime: '15:00' });
        assert.ok(!told.length, 'nothing changed, nothing sent');
    }],
    B8: ['an Insta Work alert never carries the full address', async () => {
        const src = fs.readFileSync(path.join(__dirname, '../controllers/instaCustomerController.js'), 'utf8');
        assert.ok(!/at \$\{job\.address\}/.test(src));
        assert.strictEqual((src.match(/at \$\{areaOf\(job\.address\)\}/g) || []).length, 2);
    }],
    B9: ['notes typed at checkout reach the partner once they accept', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s, { customerNotes: '  Ring 7100000000, blue gate  ' });
        assert.strictEqual((await get(id)).customerNotes, 'Ring 7100000000, blue gate');
        assert.ok(!JSON.stringify(await offered(p)).includes('blue gate'), 'not before accepting');
        await patch(p, id, { status: 'confirmed' });
        assert.ok(JSON.stringify(await offered(p)).includes('blue gate'));
        assert.strictEqual((await get(await book(c, p, s, { customerNotes: { a: 1 } }))).customerNotes, '');
    }],
    B11: ['home shows each partner\'s own lowest price', async () => {
        const p = await partner({ rating: 5 });
        await service(p, { price: 750 });
        await service(p, { name: 'Sofa', price: 640 });
        const list = (await http('GET', '/public/featured-providers')).body;
        const me = (Array.isArray(list) ? list : []).find(x => x._id === p.id);
        assert.ok(me, 'listed');
        assert.strictEqual(me.startingPrice, 640);
    }],
    B15: ['an offer stays what the customer typed, and a counter keeps the travel charge', async () => {
        await model('Category').updateOne({ _id: cat._id }, { gstPercent: 18, platformFee: 10 });
        try {
            const c = await user(), p = await partner(), s = await service(p);
            const id = await book(c, p, s, { customerOffer: 700 });
            const b = await get(id);
            const travel = b.travelCharge.amount;
            assert.ok(travel > 0, 'has travel');
            assert.strictEqual(b.customerOffer, 700);
            assert.strictEqual(b.totalAmount, 700 + 126 + 10 + travel);
            refused(await patch(p, id, { offerDecision: 'counter', counterAmount: 1001 }), 'above the service price');
            assert.strictEqual((await patch(p, id, { offerDecision: 'counter', counterAmount: 800 })).code, 200);
            assert.strictEqual((await get(id)).partnerCounterTotal, 800 + 144 + 10 + travel);
            assert.strictEqual((await put(c, id, { counterDecision: 'accept' })).code, 200);
            assert.strictEqual((await get(id)).totalAmount, 800 + 144 + 10 + travel);
            // Coins already spent on the bill stay spent on it.
            const two = await book(c, p, s, { customerOffer: 700 });
            await model('Booking').updateOne({ _id: two }, { $inc: { totalAmount: -50 }, coinDiscount: 50 });
            await patch(p, two, { offerDecision: 'counter', counterAmount: 800 });
            assert.strictEqual((await get(two)).partnerCounterTotal, 800 + 144 + 10 + travel - 50);
            const three = await book(c, p, s, { customerOffer: 700 });
            await model('Booking').updateOne({ _id: three }, { $inc: { totalAmount: -50 }, coinDiscount: 50 });
            assert.strictEqual((await patch(p, three, { status: 'confirmed', offerDecision: 'fixed_price' })).code, 200);
            assert.strictEqual((await get(three)).totalAmount, 1000 + 180 + 10 + travel - 50);
        } finally { await model('Category').updateOne({ _id: cat._id }, { gstPercent: 0, platformFee: 0 }); }
    }],
    B18: ['the dashboard counts every booking in progress as active', async () => {
        const a = await user('admin'), c = await user(), p = await partner(), s = await service(p);
        const active = async () => (await http('GET', '/admin/stats', { token: a.token })).body.activeBookings;
        const id = await book(c, p, s);
        const before = await active();
        assert.ok(before > 0, 'counts a new one');
        await patch(p, id, { status: 'confirmed' });
        assert.strictEqual(await active(), before, 'still active once accepted');
    }],
    B20: ['the request popup is sent every part of the bill', async () => {
        await model('Category').updateOne({ _id: cat._id }, { gstPercent: 18, platformFee: 10 });
        try {
            const c = await user(), p = await partner(), s = await service(p);
            const out = await emitted(async () => { await book(c, p, s); });
            const d = out.find(e => e.name === 'NEW_BOOKING_REQUEST' && e.data).data;
            assert.strictEqual(d.taxesAndFees, 190);
            assert.strictEqual(d.amount, 1000 + d.travelAmount + d.taxesAndFees);
        } finally { await model('Category').updateOne({ _id: cat._id }, { gstPercent: 0, platformFee: 0 }); }
    }],
    B22: ['an unreachable payment gateway gives a plain message', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s, { paymentMode: 'now' });
        await patch(p, id, { status: 'confirmed' });
        const r = await payOrder(c, id);
        assert.ok(r.code >= 500);
        assert.ok(/No money was taken/.test(r.body.message), r.body.message);
        assert.ok(!r.body.details);
    }],
    B25: ['a cash job lists no credit that never reached the wallet', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s);
        assert.ok((await get(id)).travelCharge.amount > 0);
        await start(p, id);
        assert.strictEqual((await finish(p, id)).code, 200);
        const rows = await model('Wallet').Transaction.find({ providerId: p.id }).lean();
        assert.ok(rows.length && rows.every(t => t.type === 'debit'), JSON.stringify(rows.map(t => [t.title, t.type])));
    }],
    R1: ['a supervisor edits/deletes only their own team and cannot self-escalate', async () => {
        const Employee = model('Employee');
        const mkEmp = (u, extra = {}) => Employee.create({
            name: 'E', employeeId: `RE${u.mobile}`, ownCode: `RE${u.mobile}`,
            email: `re${u.mobile}@t.co`, mobile: u.mobile, userId: u.id, role: 'employee', ...extra
        });
        const aU = await user('supervisor');
        const aEmp = await mkEmp(aU, { role: 'supervisor', status: 'verified', isActive: true, allowedCreationScope: 'employee_only' });

        // Victim belongs to a different supervisor.
        const otherU = await user('supervisor');
        const otherEmp = await mkEmp(otherU, { role: 'supervisor', status: 'verified', isActive: true, allowedCreationScope: 'all' });
        const victimU = await user('employee');
        const victimEmp = await mkEmp(victimU, { status: 'verified', isActive: true, managedBy: otherEmp._id, createdBy: otherU.id });

        refused(await http('PUT', `/admin/employees/${victimEmp._id}`, { token: aU.token, body: { password: 'Hacked12', allowedCreationScope: 'all', status: 'verified' } }), 'edit another team');
        assert.strictEqual((await http('DELETE', `/admin/employees/${victimEmp._id}`, { token: aU.token })).code, 403, 'delete another team');
        assert.ok(await model('User').findById(victimU.id), 'victim user survives');
        assert.ok(await Employee.findById(victimEmp._id), 'victim employee survives');

        // Own pending staff: basic edit ok, but no self-verify / no scope grant.
        const mineU = await user('employee');
        const mineEmp = await mkEmp(mineU, { status: 'pending', isActive: false, managedBy: aEmp._id, createdBy: aU.id });
        assert.strictEqual((await http('PUT', `/admin/employees/${mineEmp._id}`, { token: aU.token, body: { name: 'Renamed' } })).code, 200, 'own-team basic edit');
        await http('PUT', `/admin/employees/${mineEmp._id}`, { token: aU.token, body: { status: 'verified', isActive: true, allowedCreationScope: 'all' } });
        const after = await Employee.findById(mineEmp._id);
        assert.strictEqual(after.status, 'pending', 'no self-verify');
        assert.strictEqual(after.isActive, false, 'no self-activate');
        assert.ok(after.allowedCreationScope !== 'all', 'no scope grant');

        // Admin keeps full control.
        const adm = await user('admin');
        assert.strictEqual((await http('PUT', `/admin/employees/${victimEmp._id}`, { token: adm.token, body: { name: 'AdminEdit' } })).code, 200, 'admin unaffected');
    }],
    R2: ['a rejected withdrawal refunds the held earnings at most once', async () => {
        const { Wallet, Transaction } = model('Wallet');
        const p = await partner();
        // 500 already held: availableBalance is 0 and the request is pending.
        await Wallet.create({ providerId: p.id, balance: 0, availableBalance: 0 });
        const w = await model('Withdrawal').create({ providerId: p.id, amount: 500, status: 'pending', bankDetails: { accountNumber: '1234567890' } });
        await Transaction.create({ providerId: p.id, amount: 500, type: 'debit', status: 'pending', title: 'Withdrawal', withdrawalId: w._id });
        const adm = await user('admin');

        // The cosmetic ledger-row write throws on the first reject. A refund that
        // already happened must never be repeated by rejecting again.
        const realSave = Transaction.prototype.save;
        let boom = true;
        Transaction.prototype.save = function (...a) { if (boom) { boom = false; return Promise.reject(new Error('ledger down')); } return realSave.apply(this, a); };
        try {
            await http('PATCH', `/admin/withdrawals/${w._id}`, { token: adm.token, body: { status: 'rejected', reason: 'bad details' } });
            await http('PATCH', `/admin/withdrawals/${w._id}`, { token: adm.token, body: { status: 'rejected', reason: 'again' } });
        } finally {
            Transaction.prototype.save = realSave;
        }
        assert.strictEqual((await wallet(p.id)).availableBalance, 500, 'refunded exactly once');
        assert.strictEqual((await model('Withdrawal').findById(w._id)).status, 'rejected', 'stays rejected');
    }],
    R3: ['an employee sees only their own team bookings, not the whole platform', async () => {
        const Booking = model('Booking');
        const eU = await user('employee');
        const code = `REMP${eU.mobile}`;
        await model('Employee').create({ name: 'E', employeeId: code, ownCode: code, email: `e${eU.mobile}@t.co`, mobile: eU.mobile, userId: eU.id, role: 'employee' });

        const c = await user();
        const mkBooking = (prov) => Booking.create({
            userId: c.id, providerId: prov.id, serviceName: 'Deep Clean', serviceId: 'svc',
            bookingDate: day(2), bookingTime: '10:00', totalAmount: 500, address: 'A', status: 'completed'
        });
        const mine = await partner({ providerCategory: 'sewak', referredBy: code });
        const myBooking = await mkBooking(mine);
        const other = await partner({ providerCategory: 'sewak', referredBy: 'OTHER_CODE' });
        const otherBooking = await mkBooking(other);

        const asIds = (r) => (Array.isArray(r.body) ? r.body : []).map(b => String(b._id));
        const mineList = await http('GET', '/admin/bookings', { token: eU.token });
        assert.strictEqual(mineList.code, 200);
        const ids = asIds(mineList);
        assert.ok(ids.includes(String(myBooking._id)), 'sees own team booking');
        assert.ok(!ids.includes(String(otherBooking._id)), 'does not see another team booking');

        const stats = await http('GET', '/admin/bookings/stats', { token: eU.token });
        assert.strictEqual(stats.body.statusCounts.all, 1, 'stats scoped to own team');

        const adm = await user('admin');
        const allIds = asIds(await http('GET', '/admin/bookings', { token: adm.token }));
        assert.ok(allIds.includes(String(myBooking._id)) && allIds.includes(String(otherBooking._id)), 'admin sees all');
    }],
    R4: ['the orphaned legacy counter-offer endpoints are not exposed', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, null, s); // open: no partner chosen yet
        const r = await http('PATCH', `/bookings/${id}/counter-offer`, { token: p.token, body: { amount: 1 } });
        assert.strictEqual(r.code, 404, 'counter-offer route retired (cannot hijack/underprice)');
        assert.ok(!(await get(id)).providerId, 'open booking is not locked to a partner');
        assert.strictEqual((await http('PATCH', `/bookings/${id}/accept-counter`, { token: c.token, body: {} })).code, 404, 'accept-counter retired');
        assert.strictEqual((await http('PATCH', `/bookings/${id}/reject-counter`, { token: c.token, body: {} })).code, 404, 'reject-counter retired');
    }],
    R5: ['a lead carries the contact the customer entered, shown to a partner after unlock', async () => {
        const Lead = model('Lead');
        const leadCat = await model('Category').create({ name: 'Tutoring', businessModel: 'lead', defaultLeadPrice: 50 });
        const c = await user(), p = await partner();
        const diffPhone = '9888877766';
        assert.notStrictEqual(diffPhone, c.mobile);

        const r = await http('POST', '/leads', { token: c.token, body: {
            categoryId: String(leadCat._id),
            requirementTitle: 'Need a maths tutor now',
            requirementDesc: 'Class 10 maths, twice a week please',
            coordinates: [75.85, 22.71], locationDetail: { city: 'Indore' },
            contactName: 'Alt Name', contactPhone: diffPhone, contactEmail: 'alt@t.co'
        } });
        assert.strictEqual(r.code, 201, JSON.stringify(r.body).slice(0, 160));
        const leadId = r.body.leadId;
        const stored = await Lead.findById(leadId).lean();
        assert.strictEqual(stored.contact?.phone, diffPhone, 'the entered phone is stored on the lead');

        // After unlock the partner must see the entered contact, not the account one.
        await Lead.updateOne({ _id: leadId }, { $set: { unlockedProviders: [p.id], status: 'available' } });
        const seen = await http('GET', `/leads/${leadId}`, { token: p.token });
        assert.strictEqual(seen.code, 200, JSON.stringify(seen.body).slice(0, 160));
        assert.strictEqual(seen.body.isUnlocked, true);
        assert.strictEqual(seen.body.customer.mobile, diffPhone, 'partner sees the entered number');
        assert.strictEqual(seen.body.customer.name, 'Alt Name', 'partner sees the entered name');
    }],
    R6: ['a re-assigned Sewak is notified with the area, not the full address', async () => {
        // The reassign path needs two eligible Sewaks and the assignment service to
        // reach it; this guards the leak at the source, as homeVisitOffPartnerSideCheck
        // guards dispatch. createJob/selectPartner already mask with areaOf.
        const src = fs.readFileSync(path.join(__dirname, '../controllers/instaProviderController.js'), 'utf8');
        assert.ok(/New Insta Work job[\s\S]{0,80}at \$\{areaOf\(job\.address\)\}/.test(src),
            'the re-assignment notification masks the address with areaOf');
        assert.ok(!/at \$\{job\.address\}/.test(src),
            'no pre-acceptance Insta notification leaks the raw job.address');
    }],
    R7: ['a public ticket does not leak partner identity back to the anonymous submitter', async () => {
        const SupportTicket = model('SupportTicket');
        const p = await partner();
        const prov = await model('Provider').findById(p.id).lean();
        const r = await http('POST', '/support/public-tickets', { body: {
            subject: 'Need help with payout', description: 'My payout is stuck', role: 'provider', mobile: prov.mobile, name: 'Someone'
        } });
        assert.strictEqual(r.code, 201, JSON.stringify(r.body).slice(0, 160));
        assert.ok(!JSON.stringify(r.body).includes(prov.vendorCode), 'partner vendor code not echoed to the anonymous caller');

        // The admin-facing note is still stored for staff who read the ticket.
        const stored = await SupportTicket.findOne({ 'contactInfo.mobile': prov.mobile }).lean();
        assert.ok(stored && (stored.messages || []).some(m => String(m.text).includes(prov.vendorCode)), 'admin still sees the partner note');
    }],
    R8: ['the shared free-service allowance follows the admin setting, not a hardcoded 3', async () => {
        await model('PartnerProgram').deleteMany({});
        await model('PartnerProgram').create({ freeServiceCount: 1 });
        const leadCat = await model('Category').create({ name: 'Plumbing', businessModel: 'lead' });
        const p = await partner({ vendorType: leadCat._id, isOnline: true, canReceiveLead: true });
        await model('Provider').updateOne({ _id: p.id }, { $set: { 'freeTrial.usedServices': 1 } });
        // No wallet (zero balance): once the one allowed free lead is used, the
        // readiness check must flag a low balance.
        const r = await http('GET', '/leads/readiness', { token: p.token });
        assert.strictEqual(r.code, 200, JSON.stringify(r.body).slice(0, 160));
        assert.strictEqual(r.body.ready, false, 'one free used of one allowed -> not ready');
        assert.ok((r.body.problems || []).some(pr => pr.code === 'low_balance'), 'free allowance is exhausted at the configured count, not at 3');
    }],
    R9: ['a cash booking cannot be paid online (bill is settled as cash)', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const cash = await book(c, p, s); // paymentMode 'after' (cash) by default
        // The cash guard rejects before the gateway; without it createOrder would
        // reach Razorpay (blocked in the harness -> 500), so 400 marks the fix.
        const r = await payOrder(c, cash);
        assert.strictEqual(r.code, 400, `cash bill blocked before the gateway, got ${r.code} ${JSON.stringify(r.body).slice(0, 120)}`);
        assert.ok(/cash booking/i.test(r.body.message || ''), 'tells the customer to pay in cash');

        const online = await book(c, p, s, { paymentMode: 'now' });
        const ro = await payOrder(c, online);
        assert.ok(!(ro.code === 400 && /cash booking/i.test(ro.body.message || '')), 'an online booking is not blocked by the cash guard');
    }],
    R10: ['two concurrent bazaar unlocks charge the wallet only once', async () => {
        const { Wallet, Transaction } = model('Wallet');
        const seller = await user(), buyer = await user();
        const ad = await model('BazaarAd').create({
            sellerId: seller.id, title: 'Old bicycle for sale', description: 'Good condition bicycle, barely used, selling cheap.',
            category: 'Vehicles', price: 2000, images: ['a.jpg', 'b.jpg'],
            location: { type: 'Point', coordinates: [75.85, 22.71], areaName: 'MG Road', city: 'Indore' },
            status: 'live', contactDetails: { phone: '9876543210' }
        });
        await model('BazaarOffer').create({ adId: ad._id, buyerId: buyer.id, sellerId: seller.id, status: 'deal_locked' });
        await Wallet.create({ userId: buyer.id, balance: 1000, availableBalance: 0 });

        const call = () => http('POST', '/bazaar/unlock', { token: buyer.token, body: { adId: String(ad._id) } });
        const [r1, r2] = await Promise.all([call(), call()]);
        assert.strictEqual([r1, r2].filter(r => r.code === 200).length, 1, 'exactly one unlock succeeds');
        const w = await Wallet.findOne({ userId: buyer.id }).lean();
        const debits = await Transaction.find({ userId: buyer.id, type: 'debit', title: 'Bazaar Contact Unlock' }).lean();
        assert.strictEqual(debits.length, 1, 'wallet debited exactly once');
        assert.strictEqual(w.balance, 1000 - debits[0].amount, 'only one fee left the wallet');
    }],
    R11: ['an admin coin debit does not drain lots when the balance guard fails', async () => {
        const CoinWallet = model('CoinWallet'), CoinLot = model('CoinLot');
        const adm = await user('admin'), owner = await user();
        assert.strictEqual((await http('POST', '/admin/coins/adjust', { token: adm.token, body: { ownerId: owner.id, type: 'credit', coins: 100, reason: 'seed for test' } })).code, 200);
        const w0 = await CoinWallet.findOne({ ownerId: owner.id }).lean();
        assert.strictEqual(w0.balance, 100);
        const remBefore = (await CoinLot.find({ walletId: w0._id, status: 'active' }).lean()).reduce((s, l) => s + l.remaining, 0);
        assert.strictEqual(remBefore, 100);

        // Simulate the atomic balance guard failing (as a concurrent debit would).
        // The soonest-expiring lots must not have been drawn down.
        const realFOU = CoinWallet.findOneAndUpdate.bind(CoinWallet);
        let armed = true;
        CoinWallet.findOneAndUpdate = function (filter, ...rest) {
            if (armed && filter && filter.balance && filter.balance.$gte !== undefined) { armed = false; return Promise.resolve(null); }
            return realFOU(filter, ...rest);
        };
        let res;
        try {
            res = await http('POST', '/admin/coins/adjust', { token: adm.token, body: { ownerId: owner.id, type: 'debit', coins: 100, reason: 'debit for test' } });
        } finally {
            CoinWallet.findOneAndUpdate = realFOU;
        }
        assert.ok(res.code >= 400, `debit refused when the guard fails, got ${res.code}`);
        const remAfter = (await CoinLot.find({ walletId: w0._id, status: 'active' }).lean()).reduce((s, l) => s + l.remaining, 0);
        assert.strictEqual(remAfter, 100, 'lots untouched when the balance guard refuses the debit');
    }],
    R12: ['a lead form answers are hidden from a partner until unlock', async () => {
        const leadCat = await model('Category').create({ name: 'Movers', businessModel: 'lead', defaultLeadPrice: 50 });
        const c = await user(), p = await partner();
        const r = await http('POST', '/leads', { token: c.token, body: {
            categoryId: String(leadCat._id),
            requirementTitle: 'Need movers this weekend',
            requirementDesc: 'Two BHK shift within the city, need a truck',
            coordinates: [75.85, 22.71], locationDetail: { city: 'Indore' },
            dynamicAnswers: [{ fieldId: 'altPhone', label: 'Alternate contact number', value: '9123456780' }]
        } });
        assert.strictEqual(r.code, 201, JSON.stringify(r.body).slice(0, 160));
        const leadId = r.body.leadId;

        const seen = await http('GET', `/leads/${leadId}`, { token: p.token });
        assert.strictEqual(seen.code, 200, JSON.stringify(seen.body).slice(0, 160));
        assert.strictEqual(seen.body.isUnlocked, false);
        assert.ok(!JSON.stringify(seen.body.dynamicAnswers || []).includes('9123456780'), 'form answers are not exposed before unlock');
        assert.ok(!JSON.stringify(seen.body.dynamicAnswersPreview || []).includes('9123456780'), 'and neither is the preview');
    }],
    R13: ['global search and admin notifications are admin-only, not for all staff', async () => {
        const adm = await user('admin'), sup = await user('supervisor'), emp = await user('employee');
        for (const who of [sup, emp]) {
            assert.strictEqual((await http('GET', '/admin/search?q=test', { token: who.token })).code, 403, 'staff cannot search all users/providers');
            assert.strictEqual((await http('GET', '/admin/notifications', { token: who.token })).code, 403, 'staff cannot read platform-wide admin notifications');
        }
        assert.strictEqual((await http('GET', '/admin/search?q=test', { token: adm.token })).code, 200, 'admin can search');
        assert.strictEqual((await http('GET', '/admin/notifications', { token: adm.token })).code, 200, 'admin can read notifications');
    }],
    R14: ['an admin-created staff account gets a strong password, not 123456', async () => {
        const adm = await user('admin');
        const m = mob();
        const r = await http('POST', '/admin/employees', { token: adm.token, body: {
            name: 'Field Person', mobile: m, email: `fp${m}@t.co`, role: 'employee',
            panCard: 'ABCDE1234F', aadharCard: '123412341234', panCardPhoto: 'x', aadharCardPhoto: 'y',
            state: 'MP', city: 'Indore', address: 'A St'
        } });
        assert.strictEqual(r.code, 201, JSON.stringify(r.body).slice(0, 160));
        const pwd = r.body.credentials?.password;
        assert.ok(pwd && pwd !== '123456' && pwd.length >= 8, 'a generated password, not the weak default');
        const u = await model('User').findOne({ mobile: m });
        assert.strictEqual(await u.matchPassword('123456'), false, 'the account cannot be logged into with 123456');
        assert.strictEqual(await u.matchPassword(pwd), true, 'the returned credentials actually work');
    }],
    R15: ['a complaint status must be one of the allowed values', async () => {
        const adm = await user('admin'), c = await user(), p = await partner(), s = await service(p);
        const bk = await book(c, p, s);
        const complaint = await model('Complaint').create({ userId: c.id, bookingId: bk, issueType: 'Other', description: 'Service was not done well', status: 'open' });
        const r = await http('PUT', `/complaints/admin/${complaint._id}`, { token: adm.token, body: { status: 'totally-made-up' } });
        assert.strictEqual(r.code, 400, `invalid status rejected cleanly, got ${r.code} ${JSON.stringify(r.body).slice(0, 120)}`);
        assert.strictEqual((await model('Complaint').findById(complaint._id).lean()).status, 'open', 'the bad status was not persisted');
        assert.strictEqual((await http('PUT', `/complaints/admin/${complaint._id}`, { token: adm.token, body: { status: 'resolved' } })).code, 200, 'a valid status still works');
    }],
    R16: ['a review cannot be re-submitted, and replying to a partnerless booking is refused cleanly', async () => {
        const c = await user(), p = await partner(), s = await service(p);
        const id = await book(c, p, s);
        await start(p, id);
        assert.strictEqual((await finish(p, id)).code, 200);
        assert.strictEqual((await http('POST', `/bookings/${id}/review`, { token: c.token, body: { rating: 5, comment: 'great' } })).code, 200, 'first review goes through');
        const again = await http('POST', `/bookings/${id}/review`, { token: c.token, body: { rating: 1, comment: 'changed my mind' } });
        assert.strictEqual(again.code, 400, 'the same booking cannot be reviewed twice');
        assert.strictEqual((await get(id)).rating, 5, 'the original rating is kept');

        const open = await book(c, null, s); // no partner ever accepted it
        const r = await http('POST', `/bookings/${open}/reply`, { token: p.token, body: { reply: 'thanks' } });
        assert.strictEqual(r.code, 403, `replying to a booking with no provider is a clean 403, got ${r.code}`);
    }],
    R17: ['a database operator buried deep in the body is still refused', async () => {
        const noOperators = require('../middleware/noOperators');
        const run = (body) => new Promise((resolve) => {
            const res = { status: () => ({ json: () => resolve('400') }) };
            noOperators({ body }, res, () => resolve('next'));
        });
        assert.strictEqual(await run({ identifier: { $ne: null } }), '400', 'a shallow operator is refused');
        let deep = { $ne: null };
        for (let i = 0; i < 15; i += 1) deep = { a: deep };
        assert.strictEqual(await run(deep), '400', 'a deeply nested operator is not waved through');
        assert.strictEqual(await run({ name: 'Asha', mobile: '9876543210' }), 'next', 'a normal body passes');
    }],
    R19: ['admin add-money uses an atomic increment, not read-then-save', async () => {
        const { Wallet } = model('Wallet');
        const adm = await user('admin');
        const add = () => http('POST', '/wallet/add', { token: adm.token, body: { amount: 100, type: 'credit' } });
        await Promise.all([add(), add()]);
        const w = await Wallet.findOne({ userId: adm.id }).lean();
        assert.strictEqual(w.balance, 200, 'both concurrent credits landed (no lost update)');
    }],
    R20: ['a coupon that expires today can still be toggled today', async () => {
        const adm = await user('admin');
        const today = new Date().toISOString().slice(0, 10);
        const r = await http('POST', '/admin/coupons', { token: adm.token, body: { code: `RS${mob()}`, discount: '20%', expiryDate: today, maxUsage: 5 } });
        assert.strictEqual(r.code, 201, JSON.stringify(r.body).slice(0, 160));
        const id = r.body._id;
        const off = await http('PUT', `/admin/coupons/${id}/toggle`, { token: adm.token });
        assert.strictEqual(off.code, 200, `toggling a coupon expiring today, got ${off.code} ${JSON.stringify(off.body).slice(0, 120)}`);
        const on = await http('PUT', `/admin/coupons/${id}/toggle`, { token: adm.token });
        assert.strictEqual(on.code, 200, 're-enabling the same day is allowed');
        assert.strictEqual(on.body.isActive, true, 'coupon is active again');
    }],
    R21: ['releasing a never-spent coin hold does not inflate totalRefunded', async () => {
        const CoinService = require('../services/CoinService');
        const CoinWallet = model('CoinWallet');
        const owner = await user();
        const seed = { ownerId: owner.id, ownerType: 'customer', ownerModel: 'User' };
        await CoinService.credit({ ...seed, coins: 50, source: 'ADMIN_ADJUSTMENT', referenceId: null, description: 'seed' });
        const { redemption } = await CoinService.hold({ ...seed, coins: 5, amount: 1000, purpose: 'order' });
        assert.ok(redemption && redemption._id, 'hold created');
        await CoinService.release(redemption._id, 'cart abandoned');
        const w = await CoinWallet.findOne({ ownerId: owner.id }).lean();
        assert.strictEqual(w.totalRefunded || 0, 0, 'a released (never-committed) hold refunds nothing to the stat');
        assert.strictEqual(w.balance, 50, 'the held coins are back in the balance');
    }],
    H1: ['home services: most booked ranks real bookings, newest lists catalog, no customer data', async () => {
        const Service = model('Service');
        const Booking = model('Booking');
        // Admin catalog entries (no providerId) give the picture; Sofa Wash X is newer.
        await Service.create({ providerId: null, name: 'Home Spa X', category: 'Cleaning', categoryId: cat._id, price: 0, image: 'https://img.test/spa.jpg' });
        await wait(20);
        await Service.create({ providerId: null, name: 'Sofa Wash X', category: 'Cleaning', categoryId: cat._id, price: 0, image: 'https://img.test/sofa.jpg' });
        await Service.create({ providerId: null, name: 'Hidden X', category: 'Cleaning', categoryId: cat._id, price: 0, image: 'https://img.test/h.jpg', visible: false });

        const good = await partner();
        const unverified = await partner({ status: 'pending' });
        const spa = await service(good, { name: 'Home Spa X', price: 499 });
        await service(unverified, { name: 'Home Spa X', price: 99 }); // must not become "starts at"
        const sofa = await service(good, { name: 'Sofa Wash X', price: 299 });

        const c1 = await user();
        const c2 = await user();
        const b1 = await book(c1, good, spa, { serviceName: 'Home Spa X' });
        const b2 = await book(c2, good, spa, { serviceName: 'Home Spa X' });
        const b3 = await book(c1, good, sofa, { serviceName: 'Sofa Wash X' });
        await Booking.updateOne({ _id: b1 }, { rating: 5 });
        await Booking.updateOne({ _id: b2 }, { rating: 4 });
        await Booking.updateOne({ _id: b3 }, { status: 'cancelled' }); // cancelled never counts

        const r = await http('GET', '/public/home-services');
        assert.strictEqual(r.code, 200, JSON.stringify(r.body).slice(0, 200));
        const { mostBooked, newest } = r.body;
        const top = mostBooked.find((s) => s.name === 'Home Spa X');
        assert.ok(top, 'a booked service is listed');
        assert.strictEqual(top.bookings, 2, 'counts both live bookings');
        assert.strictEqual(top.rating, 4.5, 'average of real ratings');
        assert.strictEqual(top.ratingCount, 2);
        assert.strictEqual(top.startingPrice, 499, 'lowest price from a verified partner only');
        assert.strictEqual(top.image, 'https://img.test/spa.jpg', 'catalog picture');
        assert.ok(!mostBooked.some((s) => s.name === 'Sofa Wash X'), 'cancelled-only service is not "most booked"');
        for (let i = 1; i < mostBooked.length; i += 1) assert.ok(mostBooked[i - 1].bookings >= mostBooked[i].bookings, 'sorted by bookings');

        const names = newest.map((s) => s.name);
        assert.ok(names.indexOf('Sofa Wash X') > -1 && names.indexOf('Sofa Wash X') < names.indexOf('Home Spa X'), 'newest first');
        assert.ok(!names.includes('Hidden X'), 'hidden catalog entries stay hidden');

        const raw = JSON.stringify(r.body);
        assert.ok(!raw.includes(c1.mobile) && !raw.includes('Rose Apts') && !raw.includes(c1.id), 'no customer data in a public response');
    }],
    H2: ['home tiles: only an admin sets tile media; public sees active media only', async () => {
        const a = await user('admin'), c = await user();
        const put = (who, key, body) => http('PUT', `/admin/home-tiles/${key}`, { token: who.token, body });

        refused(await put(c, 'bazaar', { mediaType: 'image', mediaUrl: 'https://img.test/b.jpg' }), 'a customer cannot set tile media');
        refused(await http('GET', '/admin/home-tiles', { token: c.token }), 'a customer cannot read the admin list');
        refused(await put(a, 'nope', { mediaType: 'image', mediaUrl: 'https://img.test/x.jpg' }), 'unknown tile');
        refused(await put(a, 'bazaar', { mediaType: 'audio', mediaUrl: 'https://img.test/x.mp3' }), 'unknown media type');
        refused(await put(a, 'bazaar', { mediaType: 'image', mediaUrl: 'javascript:alert(1)' }), 'only http(s) links');

        assert.strictEqual((await put(a, 'bazaar', { mediaType: 'gif', mediaUrl: 'https://img.test/b.gif' })).code, 200);
        assert.strictEqual((await put(a, 'insta', { mediaType: 'video', mediaUrl: 'https://img.test/i.mp4' })).code, 200);
        assert.strictEqual((await put(a, 'refer', { mediaType: 'image', mediaUrl: 'https://img.test/r.jpg', isActive: false })).code, 200);

        const list = await http('GET', '/admin/home-tiles', { token: a.token });
        assert.strictEqual(list.code, 200);
        assert.deepStrictEqual(list.body.map((t) => t.key).sort(), ['bazaar', 'insta', 'refer', 'scrap'], 'admin sees all four tiles');

        const pub = await http('GET', '/public/home-tiles');
        assert.strictEqual(pub.code, 200);
        assert.deepStrictEqual(pub.body.tiles.bazaar, { mediaType: 'gif', mediaUrl: 'https://img.test/b.gif' });
        assert.deepStrictEqual(pub.body.tiles.insta, { mediaType: 'video', mediaUrl: 'https://img.test/i.mp4' });
        assert.ok(!pub.body.tiles.refer, 'a switched-off tile is not shown');
        assert.ok(!pub.body.tiles.scrap, 'a tile with no media is not shown');

        // Clearing the link removes the media.
        assert.strictEqual((await put(a, 'bazaar', { mediaType: 'image', mediaUrl: '' })).code, 200);
        assert.ok(!(await http('GET', '/public/home-tiles')).body.tiles.bazaar, 'cleared media is gone');
    }],
    H3: ['banners: spotlight banners stay out of the top carousel and come back on their own', async () => {
        const a = await user('admin');
        const make = (body) => http('POST', '/admin/banners', { token: a.token, body: { imageUrl: 'https://img.test/b.jpg', ctaLink: '/shops', ...body } });

        refused(await make({ title: 'Bad place', placement: 'sidebar' }), 'unknown placement');
        const top = await make({ title: 'Top H3' });
        const spot = await make({ title: 'Spot H3', description: 'Spa for women', ctaText: 'Book now', placement: 'spotlight' });
        assert.strictEqual(top.code, 201);
        assert.strictEqual(spot.code, 201);
        assert.strictEqual(top.body.placement, 'top', 'top is the default');
        assert.strictEqual(spot.body.placement, 'spotlight');
        // A banner saved before placements existed counts as a top banner.
        await model('Banner').collection.insertOne({ title: 'Old H3', imageUrl: 'https://img.test/o.jpg', active: true, priority: 0, startDate: null, endDate: null, createdAt: new Date() });

        const titles = async (q) => (await http('GET', `/public/banners${q}`)).body.map((b) => b.title);
        const plain = await titles('');
        assert.ok(plain.includes('Top H3') && plain.includes('Old H3'), 'top and older banners in the top carousel');
        assert.ok(!plain.includes('Spot H3'), 'a spotlight banner is not in the top carousel');
        const spotlight = await titles('?placement=spotlight');
        assert.deepStrictEqual(spotlight.filter((t) => t.endsWith('H3')), ['Spot H3'], 'spotlight lists spotlight banners only');

        const moved = await http('PUT', `/admin/banners/${top.body._id}`, { token: a.token, body: { placement: 'spotlight' } });
        assert.strictEqual(moved.code, 200);
        assert.ok((await titles('?placement=spotlight')).includes('Top H3'), 'a banner can be moved to the spotlight');

        // The admin's two sections each list only their own banners.
        const adminTitles = async (q) => (await http('GET', `/admin/banners${q}`, { token: a.token })).body.map((b) => b.title);
        const spotAdmin = await adminTitles('?placement=spotlight');
        const topAdmin = await adminTitles('?placement=top');
        assert.ok(spotAdmin.includes('Spot H3') && spotAdmin.includes('Top H3') && !spotAdmin.includes('Old H3'), 'Spotlight section lists spotlight banners');
        assert.ok(topAdmin.includes('Old H3') && !topAdmin.includes('Spot H3'), 'App Banners lists top (and older) banners only');
        assert.ok((await adminTitles('')).includes('Spot H3') && (await adminTitles('')).includes('Old H3'), 'no filter still lists every banner');
    }],
    H4: ['app feedback: a signed-in user sends it, only the admin reads and resolves it', async () => {
        const a = await user('admin'), c = await user(), other = await user();
        const send = (who, body) => http('POST', '/app-feedback', { token: who?.token, body });

        refused(await send(null, { rating: 5, topic: 'app', message: 'Great app, very easy to use' }), 'must be signed in');
        refused(await send(c, { rating: 9, topic: 'app', message: 'Great app, very easy to use' }), 'rating 1-5');
        refused(await send(c, { rating: 4, topic: 'weather', message: 'Great app, very easy to use' }), 'known topic');
        refused(await send(c, { rating: 4, topic: 'app', message: 'ok' }), 'a few words at least');

        const ok = await send(c, { rating: 4, topic: 'suggestion', message: '  Please add evening slots for AC service  ' });
        assert.strictEqual(ok.code, 201, JSON.stringify(ok.body));
        assert.ok(!JSON.stringify(ok.body).includes(c.mobile), 'the reply does not echo private details');

        refused(await http('GET', '/admin/app-feedback', { token: c.token }), 'a customer cannot read feedback');
        const list = await http('GET', '/admin/app-feedback', { token: a.token });
        assert.strictEqual(list.code, 200);
        const mine = list.body.items.find((f) => f.message === 'Please add evening slots for AC service');
        assert.ok(mine, 'the admin sees it, trimmed');
        assert.strictEqual(mine.rating, 4);
        assert.strictEqual(mine.topic, 'suggestion');
        assert.strictEqual(mine.status, 'new');
        assert.strictEqual(mine.user.mobile, c.mobile, 'with who sent it');
        assert.ok(list.body.stats.total >= 1 && list.body.stats.newCount >= 1 && list.body.stats.avgRating > 0, 'summary figures');

        refused(await http('PATCH', `/admin/app-feedback/${mine.id}`, { token: other.token, body: { status: 'resolved' } }), 'only the admin updates');
        refused(await http('PATCH', `/admin/app-feedback/${mine.id}`, { token: a.token, body: { status: 'deleted' } }), 'known status');
        const done = await http('PATCH', `/admin/app-feedback/${mine.id}`, { token: a.token, body: { status: 'resolved' } });
        assert.strictEqual(done.code, 200);
        const filtered = await http('GET', '/admin/app-feedback?status=resolved', { token: a.token });
        assert.ok(filtered.body.items.some((f) => f.id === mine.id) && filtered.body.items.every((f) => f.status === 'resolved'), 'status filter');

        // At most five a day from one person.
        for (let i = 0; i < 4; i += 1) assert.strictEqual((await send(c, { rating: 5, topic: 'app', message: `Nice work number ${i}` })).code, 201);
        refused(await send(c, { rating: 5, topic: 'app', message: 'One more message today' }), 'daily limit');
    }],
    H5: ['banners: the image can be removed while a video is there, never both', async () => {
        const a = await user('admin');
        const img = 'https://img.test/b.jpg', vid = 'https://img.test/b.mp4';
        const add = (body) => http('POST', '/admin/banners', { token: a.token, body: { ctaLink: '/shops', ...body } });
        const put = (id, body) => http('PUT', `/admin/banners/${id}`, { token: a.token, body });

        refused(await add({ title: 'Nothing H5', imageUrl: '' }), 'no image and no video');
        const videoOnly = await add({ title: 'Video H5', imageUrl: '', videoUrl: vid });
        assert.strictEqual(videoOnly.code, 201, JSON.stringify(videoOnly.body));

        const both = await add({ title: 'Both H5', imageUrl: img, videoUrl: vid });
        const bare = await put(both.body._id, { imageUrl: '' });
        assert.strictEqual(bare.code, 200, JSON.stringify(bare.body));
        assert.strictEqual(bare.body.imageUrl, '');
        assert.strictEqual(bare.body.videoUrl, vid, 'the video stays');
        refused(await put(both.body._id, { videoUrl: '' }), 'the video is now all it has');
        refused(await put(both.body._id, { imageUrl: 'not a link' }), 'a bad image link');
        const toggled = await http('PATCH', `/admin/banners/${both.body._id}/status`, { token: a.token });
        assert.strictEqual(toggled.code, 200, 'a video-only banner can be paused');

        const imageOnly = await add({ title: 'Image H5', imageUrl: img });
        refused(await put(imageOnly.body._id, { imageUrl: '' }), 'the image is all it has');
        assert.strictEqual((await put(imageOnly.body._id, { title: 'Image H5 b' })).code, 200, 'other edits still save');
    }],
    E1: ['admin earnings: every card follows the money that really moved', async () => {
        const a = await user('admin');
        const p = await partner({ city: 'Earnpur', shopName: 'Earn Shop' });
        const q = await partner({ city: 'Other', shopName: 'Other Shop' });
        const pid = new mongoose.Types.ObjectId(p.id);
        const now = new Date(), ago = (d) => new Date(Date.now() - d * 864e5);
        const Withdrawal = model('Withdrawal'), Banner = model('ProviderBanner');
        const rows = async (...list) => {
            await model('Booking').collection.deleteMany({ serviceName: 'Earn' });
            if (list.length) await model('Booking').collection.insertMany(list.map(o => ({
                providerId: pid, serviceName: 'Earn', status: 'completed', paymentMode: 'after', paymentStatus: 'paid',
                totalAmount: 0, adminCommission: 0, providerPayout: 0, createdAt: now, ...o
            })));
        };
        const read = async (extra = '') => {
            const r = await http('GET', `/admin/earnings?range=30d&partnerId=${p.id}${extra}`, { token: a.token });
            assert.strictEqual(r.code, 200, JSON.stringify(r.body));
            return r.body;
        };
        const cards = async (want, extra) => {
            const body = await read(extra);
            const got = Object.fromEntries(Object.keys(want).map(k => [k, body.overview[k]?.value]));
            assert.deepStrictEqual(got, want);
            return body;
        };
        const sum = (list, k) => list.reduce((t, x) => t + x[k], 0);
        const source = (b, name) => b.revenueSources.find(s => s.name === name).amount;
        const done = { totalAmount: 677, adminCommission: 41, providerPayout: 636 };
        const travel = { amount: 500, distanceKm: 9, status: 'final' };

        // A cancelled booking nobody paid for is no sale, payout, travel or refund.
        await rows(done, { status: 'cancelled', paymentStatus: 'pending', paymentMode: 'now', totalAmount: 531, travelCharge: travel });
        let b = await cards({
            grossSales: 677, companyRevenue: 41, netRevenue: 41, partnerPayout: 636, totalExpense: 636,
            totalProfit: 41, travelCharges: 0, refunds: 0
        });
        assert.strictEqual(sum(b.categories, 'revenue'), 677);
        assert.strictEqual(sum(b.categories, 'bookings'), 1);
        assert.strictEqual(sum(b.payments, 'value'), 677);
        assert.strictEqual(b.partners.topPartners[0].revenue, 677);
        assert.strictEqual(b.partners.topPartners[0].rating, null, 'no rating is made up');
        assert.strictEqual(b.travel.totalTravelCharges, 0);
        assert.strictEqual(sum(b.revenueSources, 'amount'), 677);
        assert.strictEqual(sum(b.trends.activeTrendRevenue, 'revenue'), 677);
        assert.deepStrictEqual(b.transactions.map(t => [t.transactionType, t.amount]).sort(), [['Cancelled', 0], ['Commission', 41]]);
        assert.strictEqual(b.transactionsTotal, 2);

        // Given back: the online part and the wallet part.
        await rows({ status: 'cancelled', paymentStatus: 'refunded', paymentMode: 'now', totalAmount: 400, walletPaid: 100, walletReturned: true },
            { status: 'cancelled', paymentStatus: 'paid', paymentMode: 'now', totalAmount: 0, walletPaid: 60, walletReturned: true });
        b = await cards({ grossSales: 0, partnerPayout: 0, totalProfit: 0, refunds: 560 });
        assert.deepStrictEqual(b.transactions.map(t => [t.transactionType, t.amount, t.status]).sort(), [['Refund', 500, 'success'], ['Refund', 60, 'success']]);

        // Extras paid online went to the partner on top; a declined one never happened.
        await rows({ totalAmount: 1000, adminCommission: 80, providerPayout: 920, paymentMode: 'now', extrasPayout: 300, travelCharge: { ...travel, amount: 200 },
            extraCharges: [{ item: 'Pipe', amount: 300, status: 'approved' }, { item: 'Tap', amount: 70, status: 'declined' }, { item: 'Travel Charge (9 km)', amount: 200, status: 'approved' }] });
        b = await cards({ grossSales: 1300, companyRevenue: 80, partnerPayout: 1220, totalProfit: 80, travelCharges: 200 });
        assert.deepStrictEqual([source(b, 'Service Charges'), source(b, 'Travel Charges'), source(b, 'Other Charges')], [800, 200, 300]);

        // Discounts are RozSewa's cost.
        await rows({ totalAmount: 880, coinDiscount: 50, offerSubsidy: 70, adminCommission: 100, providerPayout: 900 });
        await cards({ grossSales: 1000, coinSubsidy: 50, offerSubsidy: 70, netRevenue: -20, partnerPayout: 900, totalProfit: -20 });

        // Finished, but the online bill is still unpaid: nothing has moved yet.
        await rows({ paymentMode: 'now', paymentStatus: 'pending', onlinePayoutHeld: true, totalAmount: 1000, adminCommission: 100, providerPayout: 900 });
        await cards({ grossSales: 0, companyRevenue: 0, partnerPayout: 0, totalProfit: 0 });

        // Withdrawals: what is waiting now, however old, and what was paid today.
        await rows();
        await Withdrawal.collection.insertMany([
            { providerId: pid, amount: 5000, status: 'pending', createdAt: ago(35), updatedAt: ago(35) },
            { providerId: pid, amount: 10, status: 'pending', createdAt: now, updatedAt: now },
            { providerId: pid, amount: 700, status: 'approved', createdAt: ago(33), updatedAt: now },
            { providerId: new mongoose.Types.ObjectId(q.id), amount: 9, status: 'pending', createdAt: now, updatedAt: now }
        ]);
        b = await cards({ pendingSettlement: 5010 });
        assert.deepStrictEqual([b.settlements.pending, b.settlements.paidToday, b.settlements.pendingPartnersCount], [5010, 700, 1]);
        const town = (await http('GET', '/admin/earnings?range=30d&city=Earnpur', { token: a.token })).body;
        assert.strictEqual(town.overview.pendingSettlement.value, 5010, 'one town only');
        await Withdrawal.collection.deleteMany({ providerId: pid, status: 'approved' });
        assert.strictEqual((await read()).settlements.avgSettlementTime, 'N/A', 'no time is made up');

        // Banners: pricePaid has the GST in it, and refunded ones earned nothing.
        await Banner.collection.deleteMany({});
        await Banner.collection.insertMany([
            { provider: pid, paymentId: 'e1', pricePaid: 1180, basePrice: 1000, gstAmount: 180, createdAt: now },
            { provider: pid, paymentId: 'e2', pricePaid: 590, basePrice: 500, gstAmount: 90, refund: { status: 'refunded', amount: 590 }, createdAt: now }
        ]);
        assert.deepStrictEqual((await read()).promotions, { bannerRevenue: 1180, totalBanners: 1 });
        await Banner.collection.deleteMany({ paymentId: { $in: ['e1', 'e2'] } });
        await Withdrawal.collection.deleteMany({});
    }],
    F1: ['free services: what the partner is told is what billing does', async () => {
        const Program = model('PartnerProgram'), Provider = model('Provider');
        const rules = async (set) => { await Program.deleteMany({}); await Program.create({ freeTrialEnabled: true, freeServiceCount: 3, applyTo: 'all', ...set }); };
        const fresh = (used = 0, extra = {}) => partner({ commissionOverride: { enabled: false }, freeTrial: { usedServices: used }, ...extra });
        const told = async (p) => (await http('GET', '/provider/profile', { token: p.token })).body.freeServicesLeft;
        const c = await user();
        const job = async (p) => {
            const id = await book(c, p, await service(p));
            await start(p, id);
            const r = await finish(p, id);
            assert.strictEqual(r.code, 200, JSON.stringify(r.body));
            return get(id);
        };

        // Eligible: nothing is taken, one free job is spent.
        await rules({});
        const p = await fresh(2);
        assert.strictEqual(await told(p), 1);
        const free = await job(p);
        assert.deepStrictEqual([free.adminCommission, free.commissionStatus], [0, 'free_trial']);
        assert.strictEqual(await told(p), 0);
        assert.ok((await job(p)).adminCommission > 0, 'the fourth job is charged');

        // Switched off, a quota of 0, or another category: not free, and nobody is told it is.
        for (const set of [{ freeTrialEnabled: false }, { freeServiceCount: 0 }, { applyTo: 'selected', selectedCategories: [new mongoose.Types.ObjectId()] }]) {
            await rules(set);
            assert.strictEqual(await told(await fresh()), 0, JSON.stringify(set));
        }

        // A bigger quota: free leads must not end the trial at three.
        await rules({ freeServiceCount: 5 });
        const five = await fresh(3, { freeTrial: { usedServices: 3, trialCompletedAt: new Date() } });
        assert.strictEqual(await told(five), 2);
        assert.strictEqual((await job(five)).adminCommission, 0, 'told 2 left, so not charged');

        // Admin sees why a partner is or is not free.
        const a = await user('admin');
        const why = async (q) => (await http('GET', `/v2/admin/providers/${q.id}/commission-preview`, { token: a.token })).body.freeServices;
        assert.deepStrictEqual(await why(five), { reason: 'active', total: 5, used: 4, left: 1 });
        await rules({ freeTrialEnabled: false });
        assert.strictEqual((await why(five)).reason, 'off');

        // A referred partner joins: the one who referred gets three free jobs.
        await rules({});
        const old = await fresh(3, { freeTrial: { usedServices: 3, trialCompletedAt: new Date() } });
        const code = (await Provider.findById(old.id).lean()).vendorCode;
        const join = { ownerName: 'New One', mobile: mob().padEnd(10, '0').slice(0, 10), password: 'Secret12', shopName: 'New Shop', vendorType: String(cat._id), address: 'A', city: 'Indore', state: 'MP', referredBy: code, registrationType: 'vendor_referral' };
        await require('../utils/mobileProof').remember(join.mobile);
        const r = await http('POST', '/provider/register', { body: join });
        assert.strictEqual(r.code, 201, JSON.stringify(r.body));
        assert.strictEqual(r.body.freeServicesLeft, 3);
        assert.strictEqual(await told(old), 3, 'the promised three');
        await http('POST', '/provider/register', { body: join });
        assert.strictEqual(await told(old), 3, 'a repeat of the same registration adds nothing');
        await Program.deleteMany({});
    }],
    F2: ['settlements: free jobs are kept apart from the ones charged commission', async () => {
        const a = await user('admin'), p = await partner();
        const Booking = model('Booking');
        await Booking.deleteMany({}); await model('InstaJob').deleteMany({});
        const row = (extra) => ({ providerId: new mongoose.Types.ObjectId(p.id), serviceName: 'X', status: 'completed', paymentStatus: 'paid', createdAt: new Date(), ...extra });
        await Booking.collection.insertMany([
            row({ totalAmount: 1000, adminCommission: 100, providerPayout: 900, commissionStatus: 'global_default' }),
            row({ totalAmount: 500, adminCommission: 0, providerPayout: 500, commissionStatus: 'free_trial' })
        ]);
        const list = async (q) => (await http('GET', `/admin/commission${q}`, { token: a.token })).body;
        const charged = await list('?type=charged'), none = await list('?type=free'), all = await list('');
        assert.deepStrictEqual([charged.queue.length, charged.queueTotal, charged.queueTotals], [1, 1, { jobV: 1000, com: 100, pay: 900 }]);
        assert.deepStrictEqual([none.queue.length, none.queueTotal, none.queueTotals], [1, 1, { jobV: 500, com: 0, pay: 500 }]);
        assert.deepStrictEqual([all.queue.length, all.queueTotal], [2, 2]);
        assert.deepStrictEqual(charged.queueCounts, { charged: 1, free: 1 });
        assert.strictEqual(charged.stats.totalJobValue, 1500, 'the cards describe all work');
        assert.strictEqual(charged.stats.avgCommission, 10, 'over the jobs that were charged');
    }],
    F3: ['a commission charged by mistake is given back once, wherever the money sits', async () => {
        const a = await user('admin'), c = await user();
        await model('PartnerProgram').deleteMany({});
        const undo = (id, who = a) => http('POST', `/admin/bookings/${id}/waive-commission`, { token: who.token, body: { reason: 'was a free service' } });
        const done = async (p, extra = {}, paid = true) => {
            const id = await book(c, p, await service(p), extra);
            await patch(p, id, { status: 'confirmed' });
            if (extra.paymentMode === 'now' && paid) await pay(id, (await get(id)).totalAmount);
            await patch(p, id, { status: 'on_the_way' });
            await otpStart(p, id, (await get(id)).startOTP);
            assert.strictEqual((await finish(p, id)).code, 200);
            return id;
        };
        const used = async (p) => (await model('Provider').findById(p.id).lean()).freeTrial.usedServices;

        // Cash: the dues come down. The special rate made it charge with free jobs used up.
        const cash = await partner(), one = await done(cash), before = await get(one), owed = (await wallet(cash.id)).balance;
        assert.ok(before.adminCommission > 0);
        refused(await undo(one, c), 'a customer');
        refused(await undo(one, cash), 'the partner');
        await model('Provider').updateOne({ _id: cash.id }, { $set: { 'freeTrial.usedServices': 2 } });
        const both = await Promise.all([undo(one), undo(one)]);
        assert.deepStrictEqual(both.map(r => r.code).sort(), [200, 400], JSON.stringify(both.map(r => r.body)));
        const after = await get(one);
        assert.deepStrictEqual([after.adminCommission, after.commissionStatus], [0, 'free_trial']);
        assert.strictEqual(after.providerPayout, Math.round((before.providerPayout + before.adminCommission) * 100) / 100);
        assert.strictEqual(after.commissionSnapshot.commissionSource, 'FREE_TRIAL');
        assert.strictEqual(Math.round(((await wallet(cash.id)).balance - owed) * 100) / 100, before.adminCommission, 'once, though asked twice');
        assert.strictEqual(await used(cash), 3, 'it was a free service, so it uses one');

        // Paid online: to withdrawable earnings. No free service left, so it is a waiver.
        const online = await partner(), two = await done(online, { paymentMode: 'now' }), b2 = await get(two), had = (await wallet(online.id)).availableBalance;
        assert.strictEqual((await undo(two)).code, 200);
        assert.strictEqual(Math.round(((await wallet(online.id)).availableBalance - had) * 100) / 100, b2.adminCommission);
        assert.strictEqual((await get(two)).commissionStatus, 'waiver');
        assert.strictEqual(await used(online), 9);

        // Bill not paid yet: nothing moves now, the full payout comes with the payment.
        const held = await partner(), three = await done(held, { paymentMode: 'now' }, false), b3 = await get(three);
        assert.strictEqual(b3.onlinePayoutHeld, true);
        assert.strictEqual((await undo(three)).code, 200);
        assert.strictEqual((await wallet(held.id)).availableBalance || 0, 0);
        await pay(three, b3.totalAmount);
        await wait(300);
        assert.strictEqual((await wallet(held.id)).availableBalance, b3.providerPayout + b3.adminCommission);

        // Settlements: it moves to the free list; the rate shown is the one that was applied.
        const four = await done(await partner());
        await model('Booking').updateOne({ _id: four }, { $set: { extrasPayout: 1, 'commissionSnapshot.commissionPercentage': 43 } });
        const list = async (t) => (await http('GET', `/admin/commission?type=${t}&limit=100`, { token: a.token })).body.queue;
        const row = (await list('charged')).find(r => r._id === four);
        assert.deepStrictEqual([row.comRate, row.extras], ['43.0', 1]);
        const free = await list('free');
        for (const id of [one, two, three]) assert.ok(free.some(r => r._id === id), 'listed as free');
    }],
    G1: ['dashboard graphs: money by the Earnings rules, on Indian days, and staff see only their team', async () => {
        const { load } = require('../services/DashboardChartsService');
        const { ObjectId } = mongoose.Types;
        // Years ahead, so nothing the other tests booked is in the window.
        const now = new Date('2035-03-20T10:00:00Z'), at = (s) => new Date(s);
        const mine = new ObjectId(), other = new ObjectId();
        const row = (o) => ({ _id: new ObjectId(), providerId: mine, serviceName: 'Tap', status: 'completed', totalAmount: 100, createdAt: at('2035-03-20T05:00:00Z'), ...o });
        await model('Booking').collection.insertMany([
            row({ totalAmount: 500, coinDiscount: 20, walletPaid: 30, commissionSnapshot: { bookingCategorySnapshot: { name: 'Plumbing' } } }),
            row({ createdAt: at('2035-03-19T19:00:00Z'), status: 'pending' }), // 12:30 AM on the 20th in India
            row({ createdAt: at('2035-03-19T18:00:00Z'), providerId: other }), // 11:30 PM on the 19th
            row({ status: 'cancelled', totalAmount: 9000 }),
            row({ onlinePayoutHeld: true, totalAmount: 7000 }),
            row({ createdAt: at('2035-03-10T05:00:00Z'), totalAmount: 250 })
        ]);
        await model('InstaJob').collection.insertMany([
            { jobCode: 'g1', providerId: mine, status: 'CLOSED', finalAmount: 60, createdAt: at('2035-03-20T05:00:00Z') },
            { jobCode: 'g2', providerId: mine, status: 'REQUESTED', finalAmount: 999, createdAt: at('2035-03-20T05:00:00Z') }
        ]);
        await model('User').collection.insertOne({ name: 'C', role: 'customer', mobile: mob(), email: 'g1@t.co', createdAt: at('2035-03-20T05:00:00Z') });

        const week = await load({ days: 7, now });
        const [d19, d20] = week.series.slice(-2);
        assert.deepStrictEqual([week.series.length, d19.key, d20.key], [7, '2035-03-19', '2035-03-20']);
        assert.deepStrictEqual([d19.sales, d19.completed, d20.sales], [100, 1, 550 + 60]);
        assert.deepStrictEqual([d20.bookings, d20.completed, d20.pending, d20.cancelled, d20.customers], [4, 2, 1, 1, 1]);
        assert.deepStrictEqual([week.totals.sales, week.totals.bookings], [710, 5]);
        assert.deepStrictEqual([week.previous.sales, week.previous.bookings], [250, 1]);
        assert.deepStrictEqual(week.categories.map(c => [c.name, c.sales]), [['Plumbing', 550], ['Tap', 100], ['Insta Work', 60]]);

        const team = await load({ days: 7, now, providerIds: [mine], partnerScope: { _id: mine } });
        assert.deepStrictEqual([team.totals.sales, team.totals.bookings, team.totals.customers], [610, 4, 0]);

        const long = await load({ days: 84, now });
        assert.deepStrictEqual([long.series.length, long.weekly, long.totals.sales], [12, true, 960]);
        assert.strictEqual((await load({ days: 'abc', now })).days, 30);

        const a = await user('admin'), c = await user(), staff = await user('supervisor');
        const url = '/admin/stats/charts?days=30';
        const all = await http('GET', url, { token: a.token });
        assert.strictEqual(all.code, 200);
        assert.ok(all.body.totals.customers > 0);
        refused(await http('GET', url, { token: c.token }), 'a customer');
        const none = await http('GET', url, { token: staff.token });
        assert.deepStrictEqual([none.code, none.body.totals.bookings, none.body.totals.customers, none.body.totals.partners], [200, 0, 0, 0], 'staff without a team see nothing');
        // The same sales as the Earnings page over the same bookings.
        const earn = await http('GET', '/admin/earnings?range=30d', { token: a.token });
        assert.ok(all.body.totals.sales > 0);
        assert.strictEqual(all.body.totals.sales, Math.round(earn.body.overview.grossSales.value * 100) / 100);
    }]
};

(async () => {
    const conn = await mongoose.createConnection(uri).asPromise();
    await conn.dropDatabase();
    await conn.close();
    require('../index.js');
    for (let i = 0; i < 60 && mongoose.connection.readyState !== 1; i += 1) await wait(200);
    // Every collection and index first: building one mid-transaction conflicts with it.
    const dir = path.join(__dirname, '../models');
    fs.readdirSync(dir).forEach(f => require(path.join(dir, f)));
    for (const m of Object.values(mongoose.models)) { await m.createCollection().catch(() => {}); await m.syncIndexes(); }
    cat = await model('Category').create({ name: 'Cleaning' });

    const only = process.argv.slice(2);
    let failed = 0;
    for (const [k, [title, run]] of Object.entries(tests)) {
        if (only.length && !only.includes(k)) continue;
        try {
            await run();
            log(`  ok    #${k} ${title}`);
        } catch (e) {
            failed += 1;
            log(`  FAIL  #${k} ${title}\n          ${String(e.message).split('\n')[0].slice(0, 200)}`);
        }
    }
    log(failed ? `\n${failed} failing` : '\nall passing');
    await mongoose.disconnect();
    await wait(300);
    process.exit(failed ? 1 : 0);
})().catch(e => { err(e); process.exit(1); });
