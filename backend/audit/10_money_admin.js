// Sewak jobs end to end, training vs suspension, coupons, withdrawals, staff and admin input. BUG lines need a look.
const fs = require('fs'), path = require('path'); const L = require('./lib'); const { M, http, partner, signup, day, wal } = L; const u = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui.json')));
const say = (id, ok, m) => console.log((ok ? 'PASS ' : 'BUG  ') + id + ' :: ' + m);
const t = async (id, fn) => { try { await fn(); } catch (e) { console.log('ERR  ' + id + ' :: ' + e.stack.slice(0, 260)); } };
const short = (r, n = 150) => `${r.code} ${JSON.stringify(r.body).slice(0, n)}`; const P = () => M('Provider');
const here = { type: 'Point', coordinates: [75.8577, 22.7196] };
(async () => {
    await L.connect(); const cat = u.cat, ad = u.admin; const c = await signup('Sewak Cust'); const C = await M('Category').findById(cat).lean(); const svc = C.services.find(s => s.name === 'Deep Clean');
    const sw = (x = {}) => partner({ vendorType: cat, providerCategory: 'sewak', commissionRate: 100, subServices: ['Deep Clean'], is24x7: true, location: here, skillCertifications: [{ categoryId: cat, serviceKey: 'deep clean', serviceName: 'Deep Clean' }], ...x });
    const bookS = (extra = {}) => http('POST', '/bookings', { token: c.token, body: { providerId: null, requiredProviderCategory: 'sewak', serviceId: String(svc._id), serviceName: 'Deep Clean', items: [{ id: String(svc._id), qty: 1 }], totalAmount: 1, address: 'Flat 4, Rose Apts, MG Road, Indore, MP', location: here, paymentMode: 'after', bookingDate: day(3), bookingTime: '11:00', ...extra } });
    const st = (id, s, body) => http('PATCH', `/bookings/${id}/status`, { token: s.token, body }); const g = (id) => M('Booking').findById(id).lean();
    await t('sewak-job', async () => {
        const s = await sw(); const r = await bookS(); if (r.code !== 201) return console.log('ERR sewak book', short(r)); const id = r.body.booking._id;
        const partnerTry = await st(id, u.ravi, { status: 'confirmed' }); say('partner-takes-sewak-job', partnerTry.code >= 400, `a partner accepting a Sewak-only request -> ${short(partnerTry, 90)}`);
        const list = (await http('GET', '/bookings/provider', { token: s.token })).body; say('sewak-sees-request', Array.isArray(list) && list.some(b => b._id === id), `listed for the Sewak: ${Array.isArray(list) && list.some(b => b._id === id)}`);
        const a = partnerTry.code < 300 ? partnerTry : await st(id, s, { status: 'confirmed' }); const who = partnerTry.code < 300 ? u.ravi : s; if (a.code > 299) return console.log('ERR accept', short(a));
        await st(id, who, { status: 'on_the_way' }); await http('POST', `/bookings/${id}/start`, { token: who.token, body: { otp: (await g(id)).startOTP } }); await st(id, who, { status: 'completed' }); const e = await http('POST', `/bookings/${id}/complete`, { token: who.token, body: { otp: (await g(id)).endOTP } });
        const b = await g(id); const w = await wal(who.id); console.log(`INFO sewak-money :: complete ${e.code} total ${b.totalAmount} commission ${b.adminCommission} payout ${b.providerPayout} travel ${b.travelCharge?.amount}; dues ${w.balance} earnings ${w.availableBalance}`);
        const tx = await M('Wallet').Transaction.find({ providerId: who.id }).lean(); console.log('INFO sewak-tx ::', JSON.stringify(tx.map(x => [x.title, x.type, x.amount]))); console.log('INFO incentive ::', await M('SewakIncentiveLog').countDocuments({ sewakId: who.id }));
    });
    await t('training-suspended', async () => {
        const s = await sw({ kycVerified: true }); await P().updateOne({ _id: s.id }, { status: 'suspended', isOnline: false }); const h = { token: u.trainer.token }; const r = await http('GET', `/training-panel/${s.id}`, h); if (r.code !== 200) return console.log('ERR', short(r));
        for (const v of r.body.record.itemVerifications) await http('PUT', `/training-panel/${s.id}/verify-item`, { ...h, body: { itemId: v.itemId, verified: true } }); for (const x of r.body.record.trainingTopics) await http('PUT', `/training-panel/${s.id}/topic`, { ...h, body: { topicKey: x.key, covered: true } });
        const k = await http('POST', `/training-panel/${s.id}/complete`, { ...h, body: {} }); const n = await P().findById(s.id).lean(); say('training-lifts-suspension', n.status === 'suspended', `${short(k, 70)} -> status "${n.status}" online ${n.isOnline}`);
    });
    await t('kyc-lift', async () => {
        const p = await partner({ vendorType: cat }); await P().updateOne({ _id: p.id }, { status: 'suspended', kycStatus: 'rejected', documents: [{ id: 'live_video', url: 'x', status: 'pending' }] }); const r = await http('POST', '/provider/submit-kyc', { token: p.token, body: {} }); say('kyc-lifts-suspension', (await P().findById(p.id).lean()).status === 'suspended', `submit-kyc ${r.code} -> ${(await P().findById(p.id).lean()).status}`);
    });
    await t('coupon', async () => {
        for (const [n, b] of [['text discount', { discount: 'abc' }], ['negative', { discount: '-50' }], ['500%', { discount: '500%' }], ['past expiry', { discount: '10%', expiryDate: '2020-01-01' }], ['no code', { code: undefined, discount: '10%' }], ['zero uses', { discount: '10', maxUsage: 0 }]]) { const r = await http('POST', '/admin/coupons', { token: ad.token, body: { code: 'C' + Math.random().toString(36).slice(2, 8), expiryDate: day(5), maxUsage: 5, ...b } }); say('coupon ' + n, r.code >= 400 && r.code < 500, short(r, 110)); }
    });
    await t('withdraw', async () => {
        const p = await partner({ vendorType: cat }); await P().updateOne({ _id: p.id }, { bankDetails: { accountNumber: '12345678' + String(Date.now()).slice(-6), ifscCode: 'HDFC0001234', accountHolderName: 'Test', bankName: 'HDFC' } }); await M('Wallet').Wallet.updateOne({ providerId: p.id }, { $set: { balance: -900, availableBalance: 1000 } }, { upsert: true });
        const r = await http('POST', '/provider/withdraw', { token: p.token, body: { amount: 1000 } }); say('withdraw-with-dues', r.code >= 400, `owes ₹900, withdraws all ₹1000 -> ${short(r, 110)}`);
    });
    await t('complaint', async () => {
        const b = await M('Booking').findOne({ userId: u.customer.id }).lean(); const n0 = await M('Notification').countDocuments(); const k = await http('POST', '/complaints', { token: u.customer.token, body: { bookingId: b._id, issueType: 'Other', description: 'late' } }); await new Promise(r => setTimeout(r, 800)); say('complaint', k.code === 201, short(k, 80)); say('complaint-tells-admin', (await M('Notification').countDocuments()) > n0, 'notifications created after a complaint: ' + ((await M('Notification').countDocuments()) - n0));
        const up = await http('PUT', `/complaints/admin/${k.body._id}`, { token: ad.token, body: { status: 'resolved', adminResponse: 'done' } }); await new Promise(r => setTimeout(r, 500)); say('complaint-resolved', up.code === 200, short(up, 120));
    });
    await t('signup-otp', async () => { const m = '9' + String(Date.now()).slice(-9); const r = await http('POST', '/auth/register', { body: { name: 'Fake', mobile: m, password: 'Secret12' } }); say('register-without-otp', r.code >= 400, `account on someone else's number, no OTP -> ${r.code}`); const r2 = await http('POST', '/auth/register', { body: { name: 'Fake', mobile: '9' + String(Date.now() + 7).slice(-9), password: '1' } }); say('one-letter-password', r2.code >= 400, `password "1" -> ${short(r2, 90)}`); });
    await t('partner-service', async () => { for (const [n, b] of [['negative price', { price: -5 }], ['zero', { price: 0 }], ['text', { price: 'abc' }]]) { const r = await http('POST', '/services', { token: u.ravi.token, body: { name: 'T' + n, category: 'Cleaning', description: 'd', duration: '30', ...b } }); say('service ' + n, r.code >= 400 && r.code < 500, short(r, 100)); } });
    await t('settings', async () => { const s0 = await http('GET', '/admin/settings', { token: ad.token }); console.log('INFO settings', short(s0, 60)); const z = await http('PUT', `/admin/categories/${cat}`, { token: ad.token, body: { gstPercent: -10, platformFee: -999 } }); const n = await M('Category').findById(cat).lean(); say('negative-gst', n.gstPercent >= 0 && n.platformFee >= 0, `${z.code} gst ${n.gstPercent} fee ${n.platformFee}`); await M('Category').updateOne({ _id: cat }, { gstPercent: 18, platformFee: 10 }); });
    await t('broadcast', async () => { const r = await http('POST', '/admin/broadcast', { token: ad.token, body: {} }); say('broadcast-empty', r.code >= 400 && r.code < 500, short(r, 110)); });
    process.exit(0);
})();
