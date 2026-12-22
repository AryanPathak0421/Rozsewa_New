/**
 * The partner home page's "Manage your business" tiles, and the faults found
 * by opening every one of them:
 * - a new lead was announced as "₹0" and then charged the unlock price;
 * - a payout still waiting read "Settled" on the Earnings page;
 * - "Request Account Deletion" in Settings did nothing;
 * - Settings called every account "Verified";
 * - deleting a service or a combo used the browser's own box, which the phone
 *   app may not show;
 * - a partner with no reviews was graded "C".
 *
 *   node scripts/businessTilesCheck.js
 *   MONGODB_URI=mongodb://127.0.0.1:27119/tiles?replicaSet=rs0 node scripts/businessTilesCheck.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8');
const page = (f) => read('frontend', 'src', 'modules', 'provider', 'pages', f);

let passed = 0;
let failed = 0;
const check = async (l, f) => { try { await f(); passed += 1; console.log(`  ok  ${l}`); } catch (e) { failed += 1; console.log(`  FAIL  ${l} — ${e.message.split('\n')[0]}`); } };

(async () => {
    const leads = read('backend', 'controllers', 'leadController.js');
    await check('a lead is announced at the price it will be charged', () => {
        const create = leads.slice(leads.indexOf('const createLead'), leads.indexOf('// Notify customer'));
        assert.ok(/category\.defaultLeadPrice \|\| Number\(await getSettingVal\('lead_unlock_price', 50\)\)/.test(create));
        assert.ok(/leadPrice: fee/.test(create), 'the popup gets each partner\'s own fee');
        assert.ok(!/Lead Value/.test(read('frontend', 'src', 'modules', 'provider', 'components', 'IncomingLeadModal.jsx')));
    });
    await check('the tiles are one tap away: Manage in the bottom bar', () => {
        const nav = read('frontend', 'src', 'modules', 'provider', 'components', 'ProviderBottomNav.jsx');
        assert.ok(/label: "Manage", path: "\/provider\/manage"/.test(nav));
        assert.ok(/path="\/provider\/manage" element=\{<ProtectedRoute allowedRoles=\{\["provider", "sewak"\]\}><ProviderManage/.test(read('frontend', 'src', 'App.jsx')));
        assert.ok(/<BusinessTiles/.test(page('ProviderManage.jsx')));
        assert.ok(/\{!isMobile && <BusinessTiles \/>\}/.test(page('ProviderDashboard.jsx')), 'wider screens have no bottom bar, so they keep the tiles');
    });
    await check('Earnings says when a payout is waiting or failed', () => {
        assert.ok(/t\.status === 'pending'/.test(page('ProviderEarnings.jsx')));
    });
    await check('Settings: account deletion works and "Verified" is real', () => {
        const s = page('ProviderSettings.jsx');
        assert.ok(/to="\/provider\/profile#delete-account"/.test(s));
        assert.ok(/provider\?\.kycVerified/.test(s));
        assert.ok(/#delete-account/.test(page('ProviderProfile.jsx')));
    });
    await check('deleting asks in the app\'s own box', () => {
        for (const f of ['ProviderServices.jsx', 'ProviderSkillSessions.jsx']) {
            assert.ok(/useConfirm\(\)/.test(page(f)), f);
            assert.ok(!/(^|[^t]) !?confirm\(|\(confirm\(|!confirm\(|window\.confirm/m.test(page(f).replace(/await confirm\(/g, '')), f);
        }
    });
    await check('a service\'s details show its real price, and it can be hidden from the list', () => {
        const cards = read('frontend', 'src', 'modules', 'provider', 'components', 'MyServiceCards.jsx');
        assert.ok(!/viewService\.pricing/.test(page('ProviderServices.jsx')), 'services have no pricing field; it read just "₹"');
        assert.ok(/<Row label="Price">[\s\S]{0,60}<ServicePrice/.test(cards));
        assert.ok(/onToggle=\{\(\) => toggleVisibility\(s\)\}/.test(page('ProviderServices.jsx')));
    });
    await check('no reviews is not a grade', () => {
        assert.ok(/stats\.total === 0/.test(page('ProviderReviews.jsx')));
    });

    if (process.env.MONGODB_URI) {
        assert.ok(/127\.0\.0\.1|localhost/.test(process.env.MONGODB_URI), 'local database only');
        const mongoose = require('mongoose');
        await mongoose.connect(process.env.MONGODB_URI);
        const Provider = require('../models/Provider');
        const Service = require('../models/Service');
        const Staff = require('../models/Staff');
        const SupportTicket = require('../models/SupportTicket');
        const Setting = require('../models/Setting');
        const { Wallet } = require('../models/Wallet');
        const { getBusinessSummary } = require('../controllers/providerSummaryController');
        const id = new mongoose.Types.ObjectId();
        const other = new mongoose.Types.ObjectId();
        const summary = async (u = id) => {
            let out; let code = 200;
            await getBusinessSummary({ user: { _id: u } }, { status(c) { code = c; return this; }, json(b) { out = b; } });
            return { code, ...out };
        };
        await Setting.deleteMany({ key: 'lead_min_wallet_balance' });
        const base = { ownerName: 'T', shopName: 'T', mobile: '7000000001', email: 't@t.co', password: 'x', kycVerified: true };
        await Provider.collection.insertOne({ _id: id, ...base, providerCategory: 'partner', is24x7: false, availability: [], documents: [{ id: 'gst', status: 'rejected' }, { id: 'pan', status: 'verified' }], freeTrial: { usedServices: 99 } });
        await Service.collection.insertMany([{ providerId: id, name: 'A', visible: true }, { providerId: id, name: 'B', visible: false }, { providerId: other, name: 'C', visible: true }]);
        await Staff.collection.insertMany([{ providerId: id, name: 'S', status: 'On Leave' }, { providerId: other, name: 'O', status: 'Active' }]);
        await SupportTicket.collection.insertMany([{ providerId: id, ticketId: 'z1', status: 'open' }, { providerId: id, ticketId: 'z2', status: 'closed' }]);
        await Wallet.collection.insertOne({ providerId: id, balance: -40, availableBalance: 120 });
        try {
            await check('live figures count only this partner\'s own things', async () => {
                const s = await summary();
                assert.strictEqual(s.code, 200);
                assert.deepStrictEqual([s.services.total, s.services.comboOnly], [2, 1]);
                assert.deepStrictEqual([s.staff.total, s.staff.onLeave], [1, 1]);
                assert.strictEqual(s.support.open, 1);
                assert.deepStrictEqual([s.wallet.withdrawable, s.wallet.due], [120, 40]);
                assert.strictEqual(s.documents.rejected, 1);
                assert.strictEqual(s.hours.saved, false);
                assert.strictEqual(s.leads.needsBalance, true);
            });
            await check('a Sewak\'s services are counted from the catalogue', async () => {
                const cat = new mongoose.Types.ObjectId();
                const Category = require('../models/Category');
                await Category.collection.insertOne({ _id: cat, name: 'Tiles check', services: [{ name: 'A', basePrice: 10 }, { name: 'B', basePrice: 10 }, { name: 'C', basePrice: 0 }, { name: 'D', basePrice: 9, visibleTo: 'partner' }] });
                await Provider.collection.updateOne({ _id: id }, { $set: { providerCategory: 'sewak', vendorType: cat } });
                try {
                    assert.strictEqual((await summary()).services.total, 2);
                    await Provider.collection.updateOne({ _id: id }, { $set: { subServices: ['b '] } });
                    assert.strictEqual((await summary()).services.total, 1);
                } finally { await Category.deleteOne({ _id: cat }); }
            });
            await check('an unknown account is refused', async () => {
                assert.strictEqual((await summary(new mongoose.Types.ObjectId())).code, 404);
            });
        } finally {
            await Promise.all([Provider.deleteOne({ _id: id }), Service.deleteMany({ providerId: { $in: [id, other] } }), Staff.deleteMany({ providerId: { $in: [id, other] } }), SupportTicket.deleteMany({ providerId: id }), Wallet.deleteMany({ providerId: id })]);
            await mongoose.disconnect();
        }
    }
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
