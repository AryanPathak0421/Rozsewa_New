/**
 * Asking for the OTP again must not kill the one already sent: an SMS is often
 * late, and the first code then arrived dead. Needs a scratch replica set:
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/otpresend?replicaSet=rs0 node scripts/otpResendCheck.js
 */
const assert = require('assert');
const mongoose = require('mongoose');
const uri = process.env.TEST_DB_URI;
if (!uri || !/127\.0\.0\.1|localhost/.test(uri)) { console.error('Set TEST_DB_URI to a local scratch database.'); process.exit(1); }

// No SMS leaves this machine.
const sms = require('../utils/smsService');
const sent = [];
sms.sendSMSOTP = async (mobile, otp) => { sent.push(otp); return { success: true }; };
const OTP = require('../models/OTP');
const { sendOTP, verifyOTP } = require('../controllers/authController');

let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
const call = async (handler, body) => {
    const out = { code: 200 };
    await handler({ body }, { status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } });
    return out;
};
const mobile = `9${String(Date.now()).slice(-9)}`;
const real = Date.now;
let ahead = 0;
Date.now = () => real() + ahead;
const later = (seconds) => { ahead += seconds * 1000; };
const ask = async () => { later(31); const r = await call(sendOTP, { mobile }); assert.strictEqual(r.code, 200, JSON.stringify(r.body)); return sent.at(-1); };

(async () => {
    await mongoose.connect(uri);
    try {
        await check('Resend sends the same code, so the first SMS still works', async () => {
            const first = await ask();
            assert.strictEqual(await ask(), first);
            assert.strictEqual((await call(verifyOTP, { mobile, otp: first })).code, 200);
        });
        await check('a used code is over: it does not work twice, and the next one is new', async () => {
            const used = sent.at(-1);
            assert.strictEqual((await call(verifyOTP, { mobile, otp: used })).code, 400);
            assert.notStrictEqual(await ask(), used);
        });
        await check('Resend gives the code its full 5 minutes again', async () => {
            const code = sent.at(-1);
            await OTP.collection.updateOne({ mobile }, { $set: { createdAt: new Date(real() - 4 * 60000) } });
            assert.strictEqual(await ask(), code);
            const doc = await OTP.findOne({ mobile }).lean();
            assert.ok(Math.abs(doc.createdAt - new Date()) < 5000);
        });
        await check('a code older than 5 minutes is not sent again', async () => {
            const code = sent.at(-1);
            await OTP.collection.updateOne({ mobile }, { $set: { createdAt: new Date(real() - 5.5 * 60000) } });
            assert.notStrictEqual(await ask(), code);
        });
        await check('one code is not kept alive for ever by asking again', async () => {
            const code = sent.at(-1);
            await OTP.collection.updateOne({ mobile }, { $set: { firstSentAt: new Date(real() - 11 * 60000) } });
            assert.notStrictEqual(await ask(), code);
        });
        await check('two asks inside 30 seconds are still refused', async () => {
            await ask();
            assert.strictEqual((await call(sendOTP, { mobile })).code, 429);
        });
        console.log(`\n${passed} OTP resend checks passed.`);
    } catch (e) {
        console.error(e); process.exitCode = 1;
    } finally {
        await OTP.deleteMany({ mobile });
        await mongoose.connection.collection('verifiedmobiles').deleteOne({ _id: mobile });
        await mongoose.disconnect();
    }
})();
