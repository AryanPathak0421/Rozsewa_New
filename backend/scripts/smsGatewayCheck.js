/**
 * OTP texts go through the shared SMS service once this server has its key,
 * and the old way until then. Nothing is really sent; no database needed.
 *
 *   node scripts/smsGatewayCheck.js
 */
const assert = require('assert');
const axios = require('axios');
const { sendSMSOTP } = require('../utils/smsService');

let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
const calls = [];
let direct = 0;
let answer;
global.fetch = async (url, opts) => { calls.push({ url, opts }); return answer(); };
axios.get = async () => { direct += 1; return { data: { ErrorCode: '000' } }; };
const reply = (status, body) => () => ({ ok: status < 400, status, json: async () => body });
const logs = [];
const quiet = async (f) => {
    const real = { log: console.log, error: console.error };
    console.log = console.error = (...a) => logs.push(a.join(' '));
    try { return await f(); } finally { Object.assign(console, real); }
};
const send = () => quiet(() => sendSMSOTP('9800000001', '918268'));

(async () => {
    delete process.env.SMS_GATEWAY_URL; delete process.env.SMS_GATEWAY_KEY;
    await check('without a key the old way still sends', async () => {
        assert.strictEqual((await send()).success, true);
        assert.deepStrictEqual([direct, calls.length], [1, 0]);
    });

    process.env.SMS_GATEWAY_URL = 'https://sms.example/sms'; process.env.SMS_GATEWAY_KEY = 'zz-secret-key';
    direct = 0;
    await check('with a key the code goes to the service, once', async () => {
        answer = reply(200, { success: true });
        assert.strictEqual((await send()).success, true);
        assert.deepStrictEqual([direct, calls.length], [0, 1]);
        assert.strictEqual(calls[0].url, 'https://sms.example/sms/v1/send-otp');
        assert.strictEqual(calls[0].opts.headers.Authorization, 'Bearer zz-secret-key');
        assert.deepStrictEqual(JSON.parse(calls[0].opts.body), { phone: '9800000001', otp: '918268', type: 'login' });
    });
    await check('a refused text is a failure, not "sent", and is not tried again', async () => {
        for (const a of [reply(502, { success: false, message: 'refused' }), reply(200, { success: false }), () => { throw new Error('timeout'); }]) {
            calls.length = 0; answer = a;
            const out = await send();
            assert.strictEqual(out.success, false); assert.ok(out.error);
            assert.deepStrictEqual([direct, calls.length], [0, 1]);
        }
    });
    await check('no key, code or full number in the log', () => {
        assert.ok(logs.length >= 4);
        assert.ok(!/zz-secret-key|918268|9800000001/.test(logs.join()), logs.join('\n'));
    });
    console.log(`\n${passed} SMS service checks passed.`);
})().catch((e) => { console.error(e); process.exit(1); });
