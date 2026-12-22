/**
 * The partner Leads page, tab by tab:
 * - "My Unlocked" listed leads other partners had unlocked, and dropped the
 *   partner's own once they expired, were disputed, or the wallet fell below
 *   the minimum — with the customer's number they had paid for;
 * - a refund claim was never shown on the lead, so it could be sent again;
 * - a refused list looked like "no leads", with the balance shown as ₹0.
 *
 *   node scripts/partnerLeadsTabsCheck.js
 *   MONGODB_URI=mongodb://127.0.0.1:27119/leadtabs?replicaSet=rs0 node scripts/partnerLeadsTabsCheck.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8');

let passed = 0;
let failed = 0;
const check = async (l, f) => { try { await f(); passed += 1; console.log(`  ok  ${l}`); } catch (e) { failed += 1; console.log(`  FAIL  ${l} — ${e.message.split('\n')[0]}`); } };

(async () => {
    const page = read('frontend', 'src', 'modules', 'provider', 'pages', 'ProviderLeads.jsx');
    const ctrl = read('backend', 'controllers', 'leadController.js');
    await check('My Unlocked is the partner\'s own, whatever the balance or expiry', () => {
        assert.ok(/tab === 'unlocked'\s*\? \{ unlockedProviders: req\.user\._id/.test(ctrl));
        assert.ok(/tab === 'available' && !hasFreeLeft && walletBalance < minWalletBalance/.test(ctrl));
    });
    await check('a refused list says why, and the balance still loads', () => {
        assert.ok(/Promise\.allSettled/.test(page) && /data-leads-problem/.test(page));
    });
    await check('the partner sees their claim on the lead', () => {
        assert.ok(/lead\.myDispute/.test(page));
    });

    if (process.env.MONGODB_URI) {
        assert.ok(/127\.0\.0\.1|localhost/.test(process.env.MONGODB_URI), 'local database only');
        const mongoose = require('mongoose');
        await mongoose.connect(process.env.MONGODB_URI);
        const Provider = require('../models/Provider');
        const Lead = require('../models/Lead');
        const LeadDispute = require('../models/LeadDispute');
        const User = require('../models/User');
        const Setting = require('../models/Setting');
        const { Wallet } = require('../models/Wallet');
        const { getNearbyLeads } = require('../controllers/leadController');
        const oid = () => new mongoose.Types.ObjectId();
        const [me, other, cust, cat] = [oid(), oid(), oid(), oid()];
        const ask = async (tab) => {
            let out; let code = 200;
            await getNearbyLeads({ user: { _id: me }, query: { tab } }, { status(c) { code = c; return this; }, json(b) { out = b; } });
            return { code, message: out.message, leads: out.leads || [], names: (out.leads || []).map(l => l.requirementTitle).sort() };
        };
        await Setting.deleteMany({ key: 'lead_min_wallet_balance' });
        await Provider.collection.insertOne({ _id: me, ownerName: 'T', shopName: 'T', mobile: '7000000021', providerCategory: 'partner', vendorType: cat, freeTrial: { usedServices: 99 } });
        await Wallet.collection.insertOne({ providerId: me, balance: 500, availableBalance: 0 });
        await User.collection.insertOne({ _id: cust, name: 'Asha', mobile: '7000000022', email: 'leadtabs@t.co' });
        const mk = (requirementTitle, status, unlockedProviders, days = 1) => ({ _id: oid(), requirementTitle, status, unlockedProviders, customer: cust, categoryId: cat, nearbyProviders: [me, other], declinedProviders: [], maxUnlockLimit: 3, leadPrice: 50, expiry: new Date(Date.now() + days * 864e5), createdAt: new Date() });
        const disputed = mk('mine disputed', 'disputed', [me]);
        await Lead.collection.insertMany([
            mk('open', 'available', []), mk('open to others', 'partially_unlocked', [other]), mk('mine', 'partially_unlocked', [me]),
            mk('mine expired', 'expired', [me], -1), disputed, mk('others only', 'fully_unlocked', [other]), mk('missed', 'expired', [], -1)
        ]);
        await LeadDispute.collection.insertOne({ lead: disputed._id, provider: me, reason: 'x', adminDecision: 'pending' });
        try {
            await check('each lead is in the one tab it belongs to', async () => {
                assert.deepStrictEqual((await ask('available')).names, ['open', 'open to others']);
                assert.deepStrictEqual((await ask('unlocked')).names, ['mine', 'mine disputed', 'mine expired']);
                assert.deepStrictEqual((await ask('expired')).names, ['missed']);
            });
            await check('contact shown on own leads only', async () => {
                assert.ok((await ask('unlocked')).leads.every(l => l.isUnlocked && l.customer.mobile === '7000000022'));
                assert.ok((await ask('available')).leads.every(l => !l.isUnlocked && l.customer.mobile === 'XXXXXX'));
            });
            await check('the claim comes with the lead', async () => {
                const l = (await ask('unlocked')).leads.find(x => x.requirementTitle === 'mine disputed');
                assert.strictEqual(l.myDispute, 'pending');
            });
            await check('a low wallet hides new leads, never paid-for ones', async () => {
                await Wallet.collection.updateOne({ providerId: me }, { $set: { balance: 10 } });
                assert.strictEqual((await ask('available')).code, 403);
                assert.strictEqual((await ask('unlocked')).leads.length, 3);
            });
        } finally {
            await Promise.all([Provider.deleteOne({ _id: me }), Wallet.deleteMany({ providerId: me }), User.deleteOne({ _id: cust }), Lead.deleteMany({ categoryId: cat }), LeadDispute.deleteMany({ provider: me })]);
            await mongoose.disconnect();
        }
    }
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
