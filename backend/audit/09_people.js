// Sewak, trainer, support, scrap, staff and profile rules. Prints facts; BUG lines need a look.
const fs = require('fs'), path = require('path'); const L = require('./lib'); const { M, http, partner, signup, staff, day } = L; const u = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui.json')));
const say = (id, ok, m) => console.log((ok ? 'PASS ' : 'BUG  ') + id + ' :: ' + m);
const t = async (id, fn) => { try { await fn(); } catch (e) { console.log('ERR  ' + id + ' :: ' + e.message.slice(0, 200)); } };
const short = (r) => `${r.code} ${JSON.stringify(r.body).slice(0, 170)}`;
const Prov = () => M('Provider');
(async () => {
    await L.connect();
    const cat = u.cat, ad = u.admin, tr = u.trainer;
    const all = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(d => ({ day: d, startTime: '10:00', endTime: '18:00' }));
    await M('TrainingCenter').findByIdAndUpdate(u.centre, { categories: [cat], cities: ['Indore'], citiesNormalized: ['indore'], availability: all });
    await M('Trainer').updateMany({}, { availability: all });
    await M('Category').updateOne({ _id: cat, 'services.name': 'Deep Clean' }, { $set: { 'services.$.skillSessionRequired': true } });
    const sw = (x = {}) => partner({ vendorType: cat, providerCategory: 'sewak', subServices: ['Deep Clean'], ...x });
    await t('skill', async () => {
        const s = await sw();
        const bad = await http('POST', '/skill-sessions/book', { token: s.token, body: { serviceName: 'Deep Clean', preferredDate: '2020-01-06', preferredTimeOfDay: 'morning' } });
        say('session-past-date', bad.code >= 400, `book for 2020-01-06 -> ${bad.code} ${bad.body.status} ${bad.body.scheduledDate}`);
        const s2 = await sw();
        const two = await Promise.all([1, 2, 3].map(() => http('POST', '/skill-sessions/book', { token: s2.token, body: { serviceName: 'Deep Clean', preferredDate: day(2), preferredTimeOfDay: 'morning' } })));
        say('session-double-tap', two.filter(r => r.code === 201).length === 1, two.map(r => r.code).join());
        const ses = two.find(r => r.code === 201)?.body;
        const early = await http('PUT', `/trainer/sessions/${ses._id}/attendance`, { token: tr.token, body: { attendance: 'present' } });
        say('attendance-before-date', early.code >= 400, `marked present ${ses.scheduledDate} session today -> ${short(early).slice(0, 90)}`);
        const again = await http('PUT', `/trainer/sessions/${ses._id}/attendance`, { token: tr.token, body: { attendance: 'absent' } });
        say('attendance-twice', again.code >= 400, short(again).slice(0, 100));
    });
    await t('training', async () => {
        const s = await sw(); await http('POST', `/training-panel/${s.id}/view-document`, { token: tr.token, body: { docId: 'x' } });
        await Prov().updateOne({ _id: s.id }, { status: 'suspended', isOnline: false, skillCertifications: [{ categoryId: cat, serviceKey: 'deep clean', serviceName: 'Deep Clean' }] });
        const r = await http('GET', `/training-panel/${s.id}`, { token: tr.token }); if (r.code !== 200) return console.log('ERR training', short(r));
        for (const v of r.body.record.itemVerifications) await http('PUT', `/training-panel/${s.id}/verify-item`, { token: tr.token, body: { itemId: v.itemId, verified: true } });
        for (const x of r.body.record.trainingTopics) await http('PUT', `/training-panel/${s.id}/topic`, { token: tr.token, body: { key: x.key, covered: true } });
        const c = await http('POST', `/training-panel/${s.id}/complete`, { token: tr.token, body: {} });
        const now = await Prov().findById(s.id).lean(); say('training-lifts-suspension', now.status === 'suspended', `${short(c).slice(0, 60)} ... Sewak suspended by admin is now "${now.status}", online ${now.isOnline}`);
    });
    await t('reapply', async () => {
        const p = await partner({ vendorType: cat }); await Prov().updateOne({ _id: p.id }, { status: 'suspended' });
        const a = await http('PATCH', '/provider/reapply-kyc', { token: p.token }); const s1 = (await Prov().findById(p.id).lean()).status;
        const b = await http('POST', '/provider/submit-kyc', { token: p.token, body: {} }); const s2 = (await Prov().findById(p.id).lean()).status;
        const c = await http('PATCH', '/provider/status', { token: p.token, body: { isOnline: true, status: 'verified' } }); const s3 = await Prov().findById(p.id).lean();
        say('suspended-self-lift', s1 === 'suspended' && s2 === 'suspended' && s3.status === 'suspended', `reapply ${a.code}->${s1}, submit-kyc ${b.code}->${s2}, status ${c.code}->${s3.status} online=${s3.isOnline}`);
    });
    await t('category', async () => {
        const p = await partner({ vendorType: cat }); const r = await http('PUT', '/provider/profile', { token: p.token, body: { category: u.leadCategory } });
        const n = await Prov().findById(p.id).lean(); say('category-self-change', String(n.vendorType) === String(cat) || n.status !== 'verified', `${r.code}: verified cleaner made themself another trade; status ${n.status}`);
    });
    await t('sewak-register', async () => {
        const mobile = '7' + String(Date.now()).slice(-9);
        const r = await http('POST', '/provider/register-sewak', { body: { mobile, ownerName: 'No Pass', vendorType: cat, city: 'Indore', subServices: ['Deep Clean'] } });
        const l = await http('POST', '/provider/login', { body: { mobile, identifier: mobile, password: '123456' } });
        say('sewak-default-password', r.code >= 400 || l.code >= 400, `register without password ${r.code}; login with 123456 -> ${l.code}`);
        const m2 = '8' + String(Date.now()).slice(-9); const q = await http('POST', '/provider/register', { body: { mobile: m2, ownerName: 'No Pass', shopName: 'X', vendorType: cat, city: 'Indore' } });
        const l2 = await http('POST', '/provider/login', { body: { mobile: m2, identifier: m2, password: '123456' } }); say('partner-default-password', q.code >= 400 || l2.code >= 400, `register ${short(q).slice(0, 90)}; login 123456 -> ${l2.code}`);
    });
    await t('scrap', async () => {
        const c = await signup('Scrap Seller'); const r = await http('POST', '/scrap', { token: c.token, body: { title: 'Old fridge', address: { addressLine1: 'MG Road', city: 'Indore' } } }); const id = r.body.data._id;
        const adm = (await http('GET', '/scrap/all', { token: ad.token })).body.data.find(x => x._id === id); say('scrap-admin-phone', !!(adm.userId?.phone || adm.userId?.mobile), `admin sees seller as ${JSON.stringify(adm.userId)}`);
        const done = await http('PUT', `/scrap/${id}/complete`, { token: ad.token, body: { finalPrice: -500 } }); say('scrap-complete-from-pending', done.code >= 400, `complete a never-accepted item at -500 -> ${done.code} price ${done.body.data?.finalPrice}`);
        const r2 = await http('POST', '/scrap', { token: c.token, body: { title: 'Cooler' } }); const i2 = r2.body.data._id; await http('PUT', `/scrap/${i2}/accept`, { token: ad.token }); await http('PUT', `/scrap/${i2}/list-bazaar`, { token: ad.token, body: { bazaarPrice: 900 } });
        const b = await http('GET', '/scrap/bazaar', { token: u.other.token }); const it = (b.body.data || []).find(x => x._id === i2); say('scrap-bazaar-phone', !!it?.contactPhone, `buyer sees contactPhone=${JSON.stringify(it?.contactPhone)} price=${it?.bazaarPrice}`);
        const e = await http('POST', '/scrap', { token: c.token, body: { title: 'x', images: 'notarray', address: 'plain text' } }); say('scrap-bad-input', e.code < 500, short(e));
    });
    await t('support', async () => {
        const c = await signup('Help Me'); const e = await http('POST', '/support/tickets', { token: c.token, body: {} }); say('ticket-empty', e.code >= 400 && e.code < 500, short(e));
        const k = await http('POST', '/support/tickets', { token: c.token, body: { subject: 'Refund', description: 'where', category: 'payment', priority: 'high' } }); if (k.code !== 201) return console.log('ERR ticket', short(k)); const id = k.body._id;
        const m = await http('POST', `/support/tickets/${id}/messages`, { token: c.token, body: { text: 'hello' } }), am = await http('POST', `/support/tickets/${id}/messages`, { token: ad.token, body: { text: 'reply' } }); say('ticket-chat', m.code < 300 && am.code < 300, `${m.code} ${am.code}`);
        const em = await http('POST', `/support/tickets/${id}/messages`, { token: c.token, body: { text: '   ' } }); say('ticket-blank-msg', em.code >= 400 && em.code < 500, short(em).slice(0, 80));
        const cl = await http('PATCH', `/support/tickets/${id}/status`, { token: ad.token, body: { status: 'closed' } }); const af = await http('POST', `/support/tickets/${id}/messages`, { token: c.token, body: { text: 'still broken' } }); say('ticket-after-close', true, `close ${cl.code}, customer writes again ${af.code} status ${(await M('SupportTicket').findById(id).lean()).status}`);
        const codes = []; for (let i = 0; i < 25; i += 1) codes.push((await http('POST', '/support/public-tickets', { body: { subject: 's', description: 'd', name: 'x', mobile: u.ravi.mobile } })).code); say('public-ticket-flood', codes.includes(429), `25 tickets without login in a row -> ${[...new Set(codes)]}; all shown in that partner's list: ${(await http('GET', '/support/tickets', { token: u.ravi.token })).body.filter(x => x.subject === 's').length}`);
    });
    await t('staff', async () => {
        const e = await http('POST', '/provider/staff', { token: u.ravi.token, body: {} }); say('staff-empty', e.code >= 400 && e.code < 500, short(e));
        const s = await http('POST', '/provider/staff', { token: u.ravi.token, body: { name: 'Golu', role: 'Helper' } }); const x = await http('DELETE', `/provider/staff/${s.body._id}`, { token: u.pankaj.token }); say('staff-other', x.code >= 400, short(x).slice(0, 70));
    });
    await t('address', async () => {
        const c = await signup('Addr'); const e = await http('POST', '/auth/addresses', { token: c.token, body: {} }); say('address-empty', e.code >= 400 && e.code < 500, short(e));
        const g = await http('POST', '/auth/addresses', { token: c.token, body: { label: 'Home', address: 'A', location: { type: 'Point', coordinates: [999, 999] } } }); say('address-impossible-place', g.code >= 400 && g.code < 500, short(g).slice(0, 120));
    });
    await t('profile', async () => {
        const c = await signup('Prof'); const d = await http('PUT', '/auth/profile', { token: c.token, body: { email: u.other.mobile && (await M('User').findById(u.other.id).lean()).email } }); say('profile-dup-email', d.code >= 400 && d.code < 500, short(d).slice(0, 140));
        const x = await http('PUT', '/auth/profile', { token: c.token, body: { email: 'not-an-email' } }); say('profile-bad-email', x.code >= 400, short(x).slice(0, 110));
        const n = '9' + String(Date.now()).slice(-9); const y = await http('PUT', '/auth/profile', { token: c.token, body: { mobile: n } }); say('mobile-change-unverified', y.code >= 400, `mobile changed to a number never verified by OTP -> ${y.code}`);
    });
    await t('complaint', async () => {
        const b = await M('Booking').findOne({ userId: u.customer.id }).lean(); const k = await http('POST', '/complaints', { token: u.customer.token, body: { bookingId: b._id, issueType: 'other', description: 'late' } });
        const j = await http('POST', '/complaints', { token: u.customer.token, body: { bookingId: 'abc', issueType: 'x', description: 'y' } }); say('complaint', k.code === 201 && j.code < 500, `${short(k).slice(0, 80)} / bad id ${short(j).slice(0, 90)}`);
        const o = await http('POST', '/complaints', { token: u.other.token, body: { bookingId: b._id, issueType: 'other', description: 'late' } }); say('complaint-other-401', o.code !== 401, `someone else's booking -> ${o.code} (401 logs the person out)`);
    });
    process.exit(0);
})();
