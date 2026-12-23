/**
 * Notebook points for the partner / Sewak app:
 *  - a Sewak's Insta Work list holds only their own category's services
 *  - "Your commission" is for partners who pay per job, and a reduced rate is
 *    advertised only when a plan really lowers what they are charged
 *  - services come with their subcategory
 *  - skill sessions show even before services are picked, and booked ones always
 *  - work photos are taken with the camera, never picked from the gallery
 *  - once KYC is approved the Sewak sees their trainer's name, address and phone
 *
 *   TEST_DB_URI=mongodb://127.0.0.1:27119/fixes?replicaSet=rs0 node scripts/sewakNotebookCheck.js
 *
 * Needs the scratch database; skipped without it.
 */
const assert = require('assert');
const uri = process.env.TEST_DB_URI;
if (!uri || !/127\.0\.0\.1|localhost/.test(uri)) { console.log('skipped: no scratch database (TEST_DB_URI)'); process.exit(0); }
const mongoose = require('mongoose');
const M = (n) => require(`../models/${n}`);
const [Provider, Category, Service, InstaService, SubscriptionPlan, CommissionSlab, SkillSession, TrainingCenter, Trainer] =
    ['Provider', 'Category', 'Service', 'InstaService', 'SubscriptionPlan', 'CommissionSlab', 'SkillSession', 'TrainingCenter', 'Trainer'].map(M);
const insta = require('../controllers/instaProviderController');
const instaAdmin = require('../controllers/instaAdminController');
const commission = require('../controllers/v2CommissionController');
const skill = require('../controllers/skillSessionController');
const training = require('../controllers/trainingPanelController');
const services = require('../controllers/serviceController');
const { getPublicCategories } = require('../controllers/categoryController');

const tag = `Nb${Date.now()}`;
const city = `${tag}pur`;
const made = [];
const make = async (Model, doc) => { const d = await Model.create(doc); made.push(d); return d; };
const call = (fn, user, { body = {}, params = {}, query = {} } = {}) => new Promise((resolve) => {
    const res = { code: 200, set() { return this; }, status(s) { this.code = s; return this; }, json(b) { resolve({ code: this.code, body: JSON.parse(JSON.stringify(b)) }); } };
    fn({ body, params, query, headers: {}, user: { _id: user?._id, role: 'provider' } }, res);
});
let passed = 0; let failed = 0;
const check = async (l, f) => { try { await f(); passed += 1; console.log(`  ok  ${l}`); } catch (e) { failed += 1; console.log(`  FAIL ${l}\n       ${String(e.message).split('\n')[0]}`); } };

(async () => {
    await mongoose.connect(uri);
    try {
        const salon = await make(Category, { name: `${tag} Salon`, services: [{ name: 'Haircut', basePrice: 200, skillSessionRequired: true }, { name: 'Shave', basePrice: 100 }] });
        const wash = await make(Category, { name: `${tag} Wash`, services: [] });
        const events = await make(Category, { name: `${tag} Events`, businessModel: 'lead', services: [] });
        await make(Service, { name: 'Haircut', price: 200, categoryId: salon._id, subcategory: 'Hair', subcategoryId: new mongoose.Types.ObjectId() });
        let n = 0;
        const person = (extra) => { n += 1; return make(Provider, { mobile: `7${String(Date.now()).slice(-8)}${n}`, ownerName: 'Nb', shopName: `Nb ${n}`, password: 'Test@123', vendorCode: `${tag}${n}`, vendorType: salon._id, providerCategory: 'partner', status: 'verified', address: 'a', city, state: 'c', freeTrial: { usedServices: 0, trialCompletedAt: new Date() }, ...extra }); };
        const partner = await person({});
        const lead = await person({ vendorType: events._id });
        const sewak = await person({ providerCategory: 'sewak', status: 'pending', kycVerified: false });

        const svc = (name, cat) => make(InstaService, { name: `${tag} ${name}`, pricingType: 'per_hour', sewakRate: 100, minRate: 50, maxRate: 200, categoryId: cat?._id || null });
        const own = await svc('Beard', salon); const other = await svc('Car wash', wash); const open = await svc('Helper', null);
        const listed = async () => (await call(insta.getInstaProfile, sewak)).body.services.map(s => s.name).filter(x => x.startsWith(tag)).map(x => x.slice(tag.length + 1)).sort();

        await check("a Sewak's Insta Work list has their own category's services, and those for every category", async () => {
            assert.deepStrictEqual(await listed(), ['Beard', 'Helper']);
        });
        await check("another category's service cannot be saved either", async () => {
            const r = await call(insta.setInstaServices, sewak, { body: { services: [{ serviceId: other._id }, { serviceId: own._id }] } });
            assert.deepStrictEqual(r.body.services.map(s => s.serviceName), [own.name]);
        });
        await check('one picked earlier stays in the list, so it can be unticked', async () => {
            await Provider.updateOne({ _id: sewak._id }, { $set: { 'instaWork.services': [{ serviceId: other._id, serviceName: other.name, rate: 100 }] } });
            assert.ok((await listed()).includes('Car wash'));
            await call(insta.setInstaServices, sewak, { body: { services: [] } });
            assert.ok(!(await listed()).includes('Car wash'));
        });
        await check('admin sets the category by id, its name follows, and an old page does not wipe it', async () => {
            const base = { name: open.name, pricingType: 'per_hour', sewakRate: 100, minRate: 50, maxRate: 200, minQuantity: 1, maxQuantity: 5 };
            const up = (body) => call(instaAdmin.updateService, partner, { params: { id: open._id }, body: { ...base, ...body } });
            assert.strictEqual((await up({ categoryId: String(wash._id) })).body.service?.categoryName, wash.name);
            assert.strictEqual(String((await up({})).body.service?.categoryId), String(wash._id));
            assert.strictEqual((await up({ categoryId: String(new mongoose.Types.ObjectId()) })).code, 400);
            assert.strictEqual((await up({ categoryId: '' })).body.service?.categoryId, null);
        });

        const preview = async (u) => (await call(commission.getCommissionPreview, u)).body;
        await make(CommissionSlab, { category: salon._id, minAmount: 0, maxAmount: 999999, commissionRate: 12, providerCategory: 'all' });
        await check('"Your commission" is for partners who pay per job', async () => {
            assert.strictEqual((await preview(partner)).paysPerJob, true);
            assert.strictEqual((await preview(lead)).paysPerJob, false, 'lead-based');
            assert.strictEqual((await preview(sewak)).paysPerJob, false, 'Sewak');
        });
        await check('with no plan, or none cheaper than the current rate, no reduction is advertised', async () => {
            assert.strictEqual((await preview(partner)).reducedOffer, null);
            await make(SubscriptionPlan, { name: `${tag} Same`, price: 50, category: salon._id, commissionRate: 12 });
            await make(SubscriptionPlan, { name: `${tag} Leads`, price: 60, category: salon._id, leadCredits: 10 });
            assert.strictEqual((await preview(partner)).reducedOffer, null);
        });
        await check('a reduction shows the rate billing will really use', async () => {
            await make(SubscriptionPlan, { name: `${tag} Gold`, price: 499, planType: 'monthly', category: salon._id, commissionRate: 5, offeredCommissionRate: 9 });
            const o = (await preview(partner)).reducedOffer;
            assert.deepStrictEqual([o?.name, o?.price, o?.fromRate, o?.toRate], [`${tag} Gold`, 499, 12, 5]);
            await Provider.updateOne({ _id: partner._id }, { $set: { commissionOverride: { enabled: true, rate: 8 } } });
            assert.strictEqual((await preview(partner)).reducedOffer, null, 'a special rate is used before any plan');
        });

        await check('services come with their subcategory', async () => {
            const mine = (await call(services.getMyServices, sewak)).body;
            assert.strictEqual(mine.services.find(s => s.name === 'Haircut').subcategory, 'Hair');
            assert.strictEqual(mine.categoryServices.find(s => s.name === 'Haircut').subcategory, 'Hair');
            const cats = (await call(getPublicCategories, sewak)).body;
            const mineCat = cats.find(c => c._id === String(salon._id));
            assert.deepStrictEqual(mineCat.services.map(s => s.subcategory || ''), ['Hair', '']);
        });

        const elig = async () => (await call(skill.getEligibility, sewak)).body.filter(r => r.required);
        await check('before any service is picked, the category\'s skill sessions are listed', async () => {
            assert.deepStrictEqual((await elig()).map(r => [r.serviceName, r.sessionStatus]), [['Haircut', 'not_booked']]);
        });
        await check('a booked session shows even when its service is not among the picked ones', async () => {
            await Provider.updateOne({ _id: sewak._id }, { $set: { subServices: ['Shave'] } });
            assert.deepStrictEqual(await elig(), []);
            const s = await make(SkillSession, { sewakId: sewak._id, categoryId: salon._id, serviceName: 'Haircut', status: 'pending' });
            assert.deepStrictEqual((await elig()).map(r => [r.serviceName, r.sessionStatus, r.sessionId]), [['Haircut', 'pending', String(s._id)]]);
        });

        await check('before / after work photos open the camera, not the gallery', async () => {
            const src = (p) => require('fs').readFileSync(require('path').join(__dirname, '../../frontend/src', p), 'utf8');
            const jobs = src('modules/provider/components/RecentBookingsList.jsx');
            assert.ok(!/type="file"/.test(jobs), 'no file picker left on a job');
            assert.strictEqual((jobs.match(/<WorkPhotoButton /g) || []).length, 3);
            assert.ok(/facing="environment"/.test(src('modules/provider/components/WorkPhotoButton.jsx')));
            assert.ok(/capture=\{facing\}/.test(src('components/LivePhotoCapture.jsx')));
        });

        await check('the commission card is only for partners who pay per job, and promises only a real lower rate', async () => {
            const card = require('fs').readFileSync(require('path').join(__dirname, '../../frontend/src/modules/provider/components/CommissionOverviewCard.jsx'), 'utf8');
            assert.ok(/preview\.paysPerJob === false\) return null/.test(card));
            assert.ok(/const offer = preview\.reducedOffer/.test(card) && !/Get a lower rate/.test(card));
        });

        await check('a category with no services does not hold the Sewak on an empty list', async () => {
            const page = require('fs').readFileSync(require('path').join(__dirname, '../../frontend/src/modules/provider/pages/ProviderDashboard.jsx'), 'utf8');
            assert.ok(/needsServiceSelection = hasNotPicked && catalogState !== "empty"/.test(page));
            assert.ok(!/No services configured for your category yet/.test(page));
            assert.ok(/training-status[\s\S]{0,300}\[pickedServices, user\?\.kycVerified\]/.test(page), 'the training status is read again after picking');
        });

        const status = async () => (await call(training.getMyTrainingStatus, sewak)).body;
        const centre = await make(TrainingCenter, { name: `${tag} Centre`, cities: [city], address: '12 MG Road', contactNumber: '0731000000', categories: [] });
        const trainer = await make(Trainer, { name: 'Ramesh', mobile: `T${tag}`, password: 'x', trainingCenter: centre._id, categories: [salon._id] });
        await check('before KYC approval no trainer is given', async () => assert.strictEqual((await status()).trainer, null));
        await check("after KYC approval: the trainer's name, address and phone", async () => {
            await Provider.updateOne({ _id: sewak._id }, { $set: { kycVerified: true } });
            const t = (await status()).trainer;
            assert.deepStrictEqual([t?.name, t?.phone, t?.centreName, t?.address, t?.centrePhone], ['Ramesh', trainer.mobile, centre.name, '12 MG Road', '0731000000']);
        });
        await check('a scheduled session decides the trainer, with its date and time', async () => {
            const second = await make(Trainer, { name: 'Suresh', mobile: `S${tag}`, password: 'x', trainingCenter: centre._id, categories: [salon._id] });
            await SkillSession.updateOne({ sewakId: sewak._id }, { $set: { status: 'scheduled', trainerId: second._id, centerId: centre._id, scheduledDate: '2099-01-02', scheduledTime: '10:00' } });
            const s = await status();
            assert.deepStrictEqual(s.bookedSkillSessions, ['Haircut']);
            assert.deepStrictEqual([s.trainer?.name, s.trainer?.session?.date, s.trainer?.session?.time, s.trainer?.session?.serviceName], ['Suresh', '2099-01-02', '10:00', 'Haircut']);
        });
        await check('no trainer in the city: said so, not invented', async () => {
            await SkillSession.deleteMany({ sewakId: sewak._id });
            await Trainer.updateMany({ trainingCenter: centre._id }, { $set: { isActive: false } });
            assert.strictEqual((await status()).trainer, null);
        });
    } finally {
        for (const d of made) await d.constructor.deleteOne({ _id: d._id });
        await SkillSession.deleteMany({ serviceName: 'Haircut', categoryId: { $in: made.map(d => d._id) } });
        await require('../models/AuditLog').deleteMany({ entityName: new RegExp(`^${tag}`) }).catch(() => {});
    }
    console.log(`\n${passed} passed, ${failed} failed.`);
    process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
