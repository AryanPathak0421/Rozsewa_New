/**
 * A business tells us its staff count, who is registering it, and shows its
 * shop; the Udyam number is optional. Admin sees all of it.
 *
 *   node scripts/businessDetailsCheck.js      (no database needed)
 */
process.env.JWT_SECRET = process.env.JWT_SECRET || 'check-only-secret';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Provider = require('../models/Provider');
require('../models/User').findOne = async () => null;
require('../models/User').find = () => ({ select: () => ({ limit: () => ({ lean: async () => [] }), lean: async () => [] }) });
require('../models/Setting').findOne = async () => null;
require('../models/PaymentOrder').updateMany = async () => ({});
Object.assign(require('../utils/mobileProof'), { isProved: async () => true, use: async () => {} });
const { registerProvider } = require('../controllers/providerController');
let made;
Provider.findOne = async () => null;
require('../models/PartnerProgram').findOne = async () => null; // no rules saved: the default
Provider.create = async (doc) => { made = doc; return { ...doc, _id: 'p-new', status: 'pending' }; };
const register = (body) => new Promise((resolve) => {
    made = null;
    const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); } };
    registerProvider({ body: { mobile: '7000000073', ownerName: 'Test Owner', shopName: 'Test Shop', accountType: 'business', businessType: 'shop', password: 'RegTest@123', address: 'a', city: 'b', state: 'c', ...body } }, res);
});
const good = { staffCount: '5', designation: 'Manager', shopPhoto: 'https://res.cloudinary.com/x/shop.jpg' };
let passed = 0;
const check = async (l, f) => { await f(); passed += 1; console.log(`  ok  ${l}`); };
const src = (p) => fs.readFileSync(path.join(__dirname, '../../frontend/src/modules', p), 'utf8');

(async () => {
    await check('the details are saved, Udyam or not', async () => {
        assert.strictEqual((await register({ businessDetails: good })).code, 201);
        assert.deepStrictEqual(made.businessDetails, { staffCount: 5, designation: 'Manager', shopPhoto: good.shopPhoto, udyam: '' });
        assert.strictEqual((await register({ businessDetails: { ...good, udyam: 'udyam-up-01-0001234' } })).code, 201);
        assert.strictEqual(made.businessDetails.udyam, 'UDYAM-UP-01-0001234');
        const doc = new Provider({ businessDetails: made.businessDetails });
        assert.strictEqual(doc.businessDetails.staffCount, 5, 'the model keeps them');
    });
    await check('wrong values are refused', async () => {
        for (const bad of [{ staffCount: -1 }, { staffCount: 'abc' }, { staffCount: '' }, { staffCount: 2.5 }, { designation: '' }, { shopPhoto: '' }, { shopPhoto: 'javascript:alert(1)' }, { udyam: 'UDYAM-123' }]) {
            const r = await register({ businessDetails: { ...good, ...bad } });
            assert.strictEqual(r.code, 400, JSON.stringify(bad));
            assert.strictEqual(made, null);
        }
    });
    await check('an older app that does not send them still registers', async () => {
        assert.strictEqual((await register({})).code, 201);
        assert.strictEqual(made.businessDetails, undefined);
    });
    await check('an individual has none', async () => {
        assert.strictEqual((await register({ accountType: 'individual', businessType: undefined, businessDetails: good })).code, 201);
        assert.strictEqual(made.businessDetails, undefined);
    });
    await check('step 5 asks for them and admin sees them', async () => {
        const page = src('provider/pages/ProviderRegister.jsx');
        for (const f of ['staffCount', 'designation', 'shopPhoto', 'udyam']) assert.ok(page.includes(f), f);
        assert.ok(src('admin/pages/AdminKYC.jsx').includes('<BusinessDetails'));
        assert.ok(src('admin/pages/AdminProviders.jsx').includes('<BusinessDetails'));
    });
    console.log(`\n${passed} checks passed`);
    process.exit(0);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
