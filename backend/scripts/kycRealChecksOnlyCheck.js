/**
 * "Verified" is said only when the verification service said so.
 *
 * A live setting made a PAN "verified" whenever the service failed, a fixed OTP
 * passed any Aadhaar, and a missing licence or criminal lookup answered with a
 * made-up person. Now a service that is down means an admin checks by hand,
 * and the admin sees which numbers were really checked. SMS and ID numbers are
 * also kept out of the server log.
 *
 *   node scripts/kycRealChecksOnlyCheck.js
 */
process.env.ALLOW_KYC_VERIFICATION_BYPASS = 'true'; // the old live setting: must do nothing now
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8');

let passed = 0;
let failed = 0;
const check = async (l, f) => { try { await f(); passed += 1; console.log(`  ok  ${l}`); } catch (e) { failed += 1; console.log(`  FAIL  ${l} — ${e.message.split('\n')[0]}`); } };

(async () => {
    const Provider = require('../models/Provider');
    Provider.findOne = async () => null;
    let recorded = [];
    let KycCheck = null;
    try { KycCheck = require('../models/KycCheck'); KycCheck.updateOne = async (q) => { recorded.push(q.key); }; } catch (e) { /* not written yet */ }
    const v = require('../controllers/verifyController');

    const logs = [];
    const real = { log: console.log, warn: console.warn, error: console.error };
    const run = async (fn, body, reply) => {
        axios.post = async () => { if (reply instanceof Error) throw reply; return { data: reply }; };
        let out; let code = 200;
        ['log', 'warn', 'error'].forEach(k => { console[k] = (...a) => logs.push(a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); });
        try { await fn({ body }, { status(c) { code = c; return this; }, json(b) { out = b; } }); } finally { Object.assign(console, real); }
        return { code, ...out };
    };
    const fail = (status, data) => Object.assign(new Error('x'), status ? { response: { status, data } } : {});
    const pan = { pan: 'ABCDE1234F' };
    const aad = { aadhaarNumber: '234567890123' };
    const byHand = (r) => { assert.strictEqual(r.success, false); assert.strictEqual(r.manualReview, true); assert.notStrictEqual(r.status, 'VERIFIED'); };

    await check('a service that is down never verifies a PAN', async () => {
        for (const e of [fail(), fail(400, { message: 'Source Unavailable', error: { pan: 'ABCDE1234F' } }), fail(403, { message: 'IP not allowed' }), fail(500, {}), fail(404, {})]) byHand(await run(v.verifyPAN, pan, e));
        byHand(await run(v.verifyPAN, pan, { success: false, message: 'Source Unavailable' }));
        assert.strictEqual(recorded.length, 0);
    });
    await check('a wrong PAN is refused, not passed on to an admin', async () => {
        for (const reply of [fail(400, { message: 'Invalid PAN' }), { success: false, message: 'Invalid PAN' }]) {
            const r = await run(v.verifyPAN, pan, reply);
            assert.strictEqual(r.code, 400); assert.strictEqual(r.success, false); assert.ok(!r.manualReview);
        }
    });
    await check('a real answer verifies and is remembered', async () => {
        const r = await run(v.verifyPAN, pan, { success: true, status: 'VERIFIED', data: { name: 'A' } });
        assert.strictEqual(r.success, true); assert.strictEqual(recorded.length, 1);
        assert.ok(!recorded[0].includes('ABCDE1234F'), 'the number itself is not stored');
    });
    await check('no fixed OTP passes an Aadhaar', async () => {
        byHand(await run(v.initiateOKYC, aad, fail(403, { message: 'IP not allowed' })));
        const r = await run(v.verifyOKYC, { ...aad, sessionId: 'BYPASS-1', otp: '123456' }, fail(400, { message: 'Invalid session' }));
        assert.strictEqual(r.success, false); assert.strictEqual(r.code, 400);
    });
    await check('licence, criminal and GST lookups make nobody up', async () => {
        byHand(await run(v.verifyDrivingLicence, { licence_number: 'X', dob: '1990-01-01' }, fail(404, {})));
        byHand(await run(v.verifyCriminal, { idNumber: 'X', name: 'A', address: 'B' }, fail(404, {})));
        byHand(await run(v.verifyGST, { gstNumber: 'X' }, fail(503, {})));
    });
    await check('ID numbers stay out of the log', () => {
        assert.ok(logs.length > 0);
        assert.ok(!logs.some(l => /ABCDE1234F|234567890123/.test(l)), logs.find(l => /ABCDE1234F|234567890123/.test(l)));
    });
    await check('an SMS log has no OTP and no full number', async () => {
        const { sendSMSOTP, sendSMSMessage } = require('../utils/smsService');
        const out = [];
        axios.get = async () => ({ data: { ErrorCode: '000', ErrorMessage: 'Done', JobId: '1', MessageData: [{ Number: '919800000001', Message: 'OTP is 918268' }] } });
        ['log', 'warn', 'error'].forEach(k => { console[k] = (...a) => out.push(JSON.stringify(a)); });
        try { await sendSMSOTP('9800000001', '918268'); await sendSMSMessage('9800000001', 'code 918268'); } finally { Object.assign(console, real); }
        assert.strictEqual(out.length, 2);
        assert.ok(!/918268|9800000001/.test(out.join()), out.join());
    });
    await check('registration goes on with an admin check, and says so', () => {
        for (const f of ['SewakRegister.jsx', 'ProviderRegister.jsx']) {
            const s = read('frontend', 'src', 'modules', 'provider', 'pages', f);
            assert.ok((s.match(/data\.manualReview/g) || []).length >= 3, f);
            assert.ok(/<KycBadge state=\{verificationStatus\.pan\}/.test(s) && /<KycBadge state=\{verificationStatus\.aadhaar\}/.test(s), f);
        }
        const docs = read('frontend', 'src', 'modules', 'provider', 'pages', 'ProviderDocuments.jsx');
        assert.ok(/isVerified === true && \(/.test(docs) && /isVerified === "manual" && \(/.test(docs));
    });
    await check('admins see which numbers were really checked', () => {
        const ctrl = read('backend', 'controllers', 'adminController.js');
        assert.ok((ctrl.match(/withKycChecks\(/g) || []).length >= 4);
        for (const f of ['AdminKYC.jsx', 'AdminProviders.jsx', 'AdminVerifySewak.jsx']) assert.ok(/<KycCheckNote /.test(read('frontend', 'src', 'modules', 'admin', 'pages', f)), f);
    });
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
