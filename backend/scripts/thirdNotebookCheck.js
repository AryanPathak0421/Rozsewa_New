/**
 * Third notebook:
 *  - an Insta service must have a category, and only Sewaks of it see it or get its jobs
 *  - a Sewak's driving licence number is kept, and admin sees whether it was checked online
 *  - a starter kit unlocks the services it is for: without the approved kit a
 *    Sewak gets no jobs for them and cannot add them once live
 *  - Sewaks already live before this are not affected
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/fixes?replicaSet=rs0 node scripts/thirdNotebookCheck.js
 *
 * Needs the scratch database; skipped without it.
 */
const assert = require('assert');
const uri = process.env.TEST_DB_URI;
if (!uri || !/127\.0\.0\.1|localhost/.test(uri)) { console.log('skipped: no scratch database (TEST_DB_URI)'); process.exit(0); }
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test';
const mongoose = require('mongoose');
const M = (n) => require(`../models/${n}`);
const [Provider, Category, InstaService, StarterKitItem, TrainingRecord, KycCheck] =
    ['Provider', 'Category', 'InstaService', 'StarterKitItem', 'TrainingRecord', 'KycCheck'].map(M);
const insta = require('../controllers/instaProviderController');
const instaAdmin = require('../controllers/instaAdminController');
const training = require('../controllers/trainingPanelController');
const kits = require('../controllers/starterKitController');
const store = require('../controllers/kitOrderController');
const services = require('../controllers/serviceController');
const { selectServices, registerSewak, uploadDocument } = require('../controllers/providerController');
const { findCandidates } = require('../services/InstaAssignmentService');
const mobileProof = require('../utils/mobileProof');
let gate = {};
try { gate = require('../utils/kitGate'); } catch { /* not there yet: the checks below fail */ }

const tag = `Tn${Date.now()}`;
const made = [];
const make = async (Model, doc) => { const d = await Model.create(doc); made.push(d); return d; };
const call = (fn, user, { body = {}, params = {}, query = {} } = {}) => new Promise((resolve) => {
    const res = { code: 200, set() { return this; }, status(s) { this.code = s; return this; }, json(b) { resolve({ code: this.code, body: JSON.parse(JSON.stringify(b)) }); } };
    fn({ body, params, query, headers: {}, user: { _id: user?._id, role: 'provider' }, actor: { isAdmin: true, model: 'User', id: user?._id, name: 'Admin' } }, res);
});
let passed = 0; let failed = 0;
const check = async (l, f) => { try { await f(); passed += 1; console.log(`  ok  ${l}`); } catch (e) { failed += 1; console.log(`  FAIL ${l}\n       ${String(e.message).split('\n')[0]}`); } };

(async () => {
    await mongoose.connect(uri);
    try {
        const salon = await make(Category, { name: `${tag} Salon`, services: ['Haircut', 'Fade cut', 'Beard', 'Facial'].map(name => ({ name, basePrice: 100 })), combos: [{ name: 'Groom', services: ['Haircut', 'Beard'], sewakPrice: 150 }] });
        const wash = await make(Category, { name: `${tag} Wash`, services: [] });
        let n = 0;
        const sewakOf = (extra) => { n += 1; return make(Provider, { mobile: `6${String(Date.now()).slice(-8)}${n}`, ownerName: 'Tn', shopName: 'Tn', password: 'Test@123', vendorCode: `${tag}${n}`, vendorType: salon._id, providerCategory: 'sewak', status: 'pending', kycVerified: true, address: 'a', city: tag, state: 'c', ...extra }); };

        // ── Insta ───────────────────────────────────────────────────────────
        const instaBody = { name: `${tag} Car wash`, pricingType: 'per_hour', sewakRate: 100, minRate: 50, maxRate: 200, minQuantity: 1, maxQuantity: 5 };
        await check('an Insta service cannot be made or saved without a category', async () => {
            const r = await call(instaAdmin.createService, salon, { body: instaBody });
            if (r.body.service) made.push(await InstaService.findById(r.body.service._id));
            assert.strictEqual(r.code, 400); assert.ok(/category/i.test(r.body.message), r.body.message);
        });
        const old = await make(InstaService, { ...instaBody, name: `${tag} Old`, categoryId: null });
        const electrician = await sewakOf({ status: 'verified', location: { type: 'Point', coordinates: [75.8, 22.7] },
            instaWork: { enabled: true, lastPingAt: new Date(), services: [{ serviceId: old._id, serviceName: old.name, rate: 100 }] } });
        await check('one left without a category is offered to no Sewak', async () => {
            const other = await sewakOf({});
            assert.ok(!(await call(insta.getInstaProfile, other)).body.services.some(s => s.name === old.name));
        });
        await check("a Sewak of another category gets none of its jobs", async () => {
            const got = async () => (await findCandidates({ service: await InstaService.findById(old._id), supplyModel: 'sewak', location: { lng: 75.8, lat: 22.7, coordinates: [75.8, 22.7], type: 'Point' }, config: { pingFreshnessMinutes: 5, maxConcurrentJobs: 1, searchRadiusKm: 10, sewakRadiusKm: 10, partnerRadiusKm: 10 } })).filter(c => String(c.providerId) === String(electrician._id)).length;
            await InstaService.updateOne({ _id: old._id }, { $set: { categoryId: salon._id } });
            assert.strictEqual(await got(), 1, 'own category');
            await InstaService.updateOne({ _id: old._id }, { $set: { categoryId: wash._id } });
            assert.strictEqual(await got(), 0, 'another category');
        });

        // ── Licence ─────────────────────────────────────────────────────────
        await check("the licence number is kept, waits for admin review, and shows whether it was checked online", async () => {
            const mobile = `6${String(Date.now()).slice(-9)}`;
            await mobileProof.remember(mobile);
            const base = { mobile, ownerName: 'Tn Reg', password: 'Test@123', vendorType: salon._id, address: 'a', city: tag, state: 'c' };
            assert.strictEqual((await call(registerSewak, null, { body: { ...base, kycLicence: '!!' } })).code, 400);
            const r = await call(registerSewak, null, { body: { ...base, kycLicence: 'mh14 2011-0012345' } });
            const p = await Provider.findOne({ mobile }); if (p) made.push(p);
            assert.strictEqual(p?.kycLicence, 'MH1420110012345', JSON.stringify(r.body));
            assert.deepStrictEqual(p.documents.filter(d => d.id === 'license').map(d => d.status), ['pending']);
            const { recordKycCheck, withKycChecks } = require('../services/kycChecks');
            assert.strictEqual((await withKycChecks(p)).kycChecks.license, false);
            await recordKycCheck('license', 'MH1420110012345');
            assert.strictEqual((await withKycChecks(p)).kycChecks.license, true);
            await KycCheck.deleteMany({ kind: 'license' });
            const second = `6${String(Date.now() + 7).slice(-9)}`;
            await mobileProof.remember(second);
            const dup = await call(registerSewak, null, { body: { ...base, mobile: second, kycLicence: 'MH1420110012345' } });
            const p2 = await Provider.findOne({ mobile: second }); if (p2) made.push(p2);
            assert.strictEqual(dup.code, 400); assert.ok(/licence/i.test(dup.body.message));
        });
        await check('a licence number sent later from Documents is kept too', async () => {
            const s = await sewakOf({});
            await call(uploadDocument, s, { body: { docId: 'license', docNumber: 'ka0120190001234' } });
            assert.strictEqual((await Provider.findById(s._id)).kycLicence, 'KA0120190001234');
        });

        // ── Starter kits ────────────────────────────────────────────────────
        const addKit = async (name, list, extra = {}) => {
            const r = await call(kits.createStarterKitItem, salon, { body: { name, categoryId: String(salon._id), price: 500, services: list, ...extra } });
            if (r.body._id) made.push(await StarterKitItem.findById(r.body._id));
            return r;
        };
        const hairKit = (await addKit('Haircut kit', ['Haircut', 'Fade cut'], { isMandatory: true })).body;
        const beardKit = (await addKit('Beard kit', ['Beard'], { isMandatory: true })).body;
        await check("admin links a kit to services of its own category only", async () => {
            assert.deepStrictEqual(hairKit.services, ['Haircut', 'Fade cut']);
            assert.strictEqual((await addKit('Bad', ['Wiring'])).code, 400);
            const up = await call(kits.updateStarterKitItem, salon, { params: { id: beardKit._id }, body: { services: ['Wiring'] } });
            assert.strictEqual(up.code, 400);
        });
        const s = await sewakOf({});
        const pick = (list, who = s) => call(selectServices, who, { body: { subServices: list } });
        const panel = async (who = s) => (await call(training.getRecord, salon, { params: { sewakId: String(who._id) } })).body;
        const tick = (kit, verified = true, who = s) => call(training.verifyItem, salon, { params: { sewakId: String(who._id) }, body: { itemId: kit._id, verified } });
        const topics = async (who = s) => { for (const t of (await panel(who)).record.trainingTopics) await call(training.setTopic, salon, { params: { sewakId: String(who._id) }, body: { topicKey: t.key, covered: true } }); };
        const finish = (who = s) => call(training.completeTraining, salon, { params: { sewakId: String(who._id) } });
        const status = async (who = s) => (await call(training.getMyTrainingStatus, who)).body;
        const mine = async (who = s) => Object.fromEntries((await call(services.getMyServices, who)).body.categoryServices.map(x => [x.name, x.kitNeeded || null]));
        const jobs = async (serviceName, who = s) => {
            const p = await Provider.findById(who._id).lean();
            return gate.missingKits(p, { serviceName }, await gate.kitServices(salon._id), (await gate.approvedKits([p._id])).get(String(p._id)));
        };

        await check('before training a Sewak may pick any service, and sees which kit each one needs', async () => {
            assert.strictEqual((await pick(['Haircut', 'Beard'])).code, 200);
            assert.deepStrictEqual(await mine(), { Haircut: 'Haircut kit', 'Fade cut': 'Haircut kit', Beard: 'Beard kit', Facial: null });
        });
        await check('with none of the kits, training cannot be completed', async () => {
            await topics();
            assert.deepStrictEqual((await status()).missingItems.map(i => i.itemName).sort(), ['Beard kit', 'Haircut kit']);
            assert.strictEqual((await status()).missingText, 'Haircut kit or Beard kit');
            const r = await finish();
            assert.strictEqual(r.code, 400); assert.ok(/Haircut kit/.test(r.body.message), r.body.message);
        });
        await check('one kit is enough to go live, with only its services open', async () => {
            assert.strictEqual((await tick(hairKit)).body.gates.canComplete, true);
            assert.deepStrictEqual((await status()).missingItems, []);
            assert.deepStrictEqual((await status()).lockedServices.map(l => [l.service, l.kit]), [['Beard', 'Beard kit']]);
            assert.strictEqual((await finish()).code, 200);
            assert.deepStrictEqual(await jobs('Haircut (Standard Service)'), []);
            assert.deepStrictEqual(await jobs('Haircut (Standard Service), Beard (Standard Service)'), ['Beard kit']);
            assert.deepStrictEqual(await jobs('Groom (Combo Offer)'), ['Beard kit'], 'a combo needs the kit of every service in it');
            assert.deepStrictEqual(await jobs('Facial (Standard Service)'), [], 'a service no kit is for stays open');
        });
        await check('once live, a service whose kit is not approved cannot be added', async () => {
            const live = await sewakOf({ subServices: ['Haircut'] });
            await tick(hairKit, true, live); await topics(live);
            assert.strictEqual((await finish(live)).code, 200);
            const r = await pick(['Haircut', 'Beard'], live);
            assert.strictEqual(r.code, 400); assert.ok(/Beard kit/.test(r.body.message), r.body.message);
            assert.strictEqual((await pick(['Haircut', 'Fade cut', 'Facial'], live)).code, 200, 'same kit, and no kit');
        });
        await check('a kit bought later is approved after training, and opens its services', async () => {
            const rec = (await panel()).record;
            assert.strictEqual(rec.status, 'training_done');
            assert.deepStrictEqual(rec.itemVerifications.find(i => i.itemName === 'Beard kit').services, ['Beard']);
            assert.strictEqual((await tick(beardKit)).code, 200);
            assert.strictEqual((await panel()).record.status, 'training_done', 'stays live');
            assert.deepStrictEqual(await jobs('Beard'), []);
            assert.strictEqual((await mine()).Beard, null);
        });
        await check('a kit published after a Sewak went live reaches the trainer\'s list too', async () => {
            const facial = (await addKit('Facial kit', ['Facial'])).body;
            assert.ok((await panel()).record.itemVerifications.some(i => i.itemName === 'Facial kit'));
            assert.deepStrictEqual(await jobs('Facial'), ['Facial kit']);
            await StarterKitItem.deleteOne({ _id: facial._id });
        });
        await check('Sewaks live before this keep all their services', async () => {
            const before = await sewakOf({ status: 'verified', subServices: ['Haircut', 'Beard'] });
            await make(TrainingRecord, { sewakId: before._id, categoryId: salon._id, status: 'training_done', trainingCompleted: true });
            assert.deepStrictEqual(await jobs('Beard', before), []);
            assert.strictEqual((await mine(before)).Beard, null);
            assert.strictEqual((await pick(['Haircut', 'Beard', 'Facial'], before)).code, 200);
            assert.deepStrictEqual((await panel(before)).record.itemVerifications, []);
        });
        await check('a common item (no services) that is mandatory still holds everyone', async () => {
            const shirt = (await addKit('T-Shirt', [], { isMandatory: true })).body;
            const x = await sewakOf({ subServices: ['Haircut'] });
            await tick(hairKit, true, x); await topics(x);
            assert.ok(/T-Shirt/.test((await finish(x)).body.message));
            assert.strictEqual((await tick(shirt, true, x)).code, 200);
            assert.strictEqual((await finish(x)).code, 200);
            assert.strictEqual((await tick(shirt, false, x)).code, 400, 'the finished checklist stays closed for common items');
        });
        await check('the kit store says which services each kit opens', async () => {
            const cat = (await call(store.getCatalog, s)).body;
            assert.deepStrictEqual(cat.items.find(i => i.name === 'Haircut kit').services, ['Haircut', 'Fade cut']);
        });

        // ── Screens ─────────────────────────────────────────────────────────
        const src = (p) => require('fs').readFileSync(require('path').join(__dirname, '../../frontend/src/modules', p), 'utf8');
        await check('the partner home shows no commission rate', async () => {
            const home = src('provider/pages/ProviderDashboard.jsx');
            assert.ok(!/appliedSource !== "FREE_TRIAL"/.test(home) && !/Your commission could not be loaded/.test(home));
            assert.ok(!/homePlan\.(toRate|fromRate)/.test(home));
            assert.ok(!/After commission/.test(src('provider/components/EarningsWidget.jsx')));
            assert.ok(/surface !== "dashboard" && req\.adminCommission > 0/.test(src('provider/components/RecentBookingsList.jsx')));
        });
        await check('Sewak registration goes from the mobile straight to the categories, with no GST', async () => {
            const reg = src('provider/pages/SewakRegister.jsx');
            assert.ok(!/businessModels|Business Model/.test(reg) && !/\bgst\b/i.test(reg));
            assert.ok(/data-licence/.test(reg) && /\/verify\/driving_licence/.test(reg));
            assert.ok(reg.indexOf('<AddressLocator') < reg.indexOf('>Aadhaar<'), 'the address comes first');
        });
        await check('a Sewak is not asked for GST, in the app or by admin', async () => {
            assert.ok(/providerCategory === "sewak"/.test(src('provider/pages/ProviderDocuments.jsx')));
            assert.ok(!/id: 'gst', label: 'GST Certificate', required: false \},\n/.test(src('admin/pages/AdminVerifySewak.jsx').replace(/\r/g, '')));
        });
        await check('services can be searched while choosing them', async () => {
            assert.ok(/data-service-search/.test(src('provider/components/ServiceSearch.jsx')));
            assert.ok(/<ServiceSearch/.test(src('provider/pages/ProviderDashboard.jsx')) && /<ServiceSearch/.test(src('provider/pages/ProviderServices.jsx')));
        });
        await check('registration may check a licence before there is an account, rationed like PAN', async () => {
            const routes = require('fs').readFileSync(require('path').join(__dirname, '../routes/verifyRoutes.js'), 'utf8');
            assert.ok(/'\/driving_licence', signedInOrRationed/.test(routes));
        });
    } finally {
        await TrainingRecord.deleteMany({ sewakId: { $in: made.map(d => d._id) } });
        for (const d of made) await d.constructor.deleteOne({ _id: d._id });
        await mongoose.disconnect();
    }
    console.log(`\n${passed} checks passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
