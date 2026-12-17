// After 07: adds the roles and records the page sweep needs. Run 01..06 after it for more data.
const fs = require('fs'), path = require('path'); const L = require('./lib'); const { M, http, partner, staff } = L; const f = path.join(__dirname, 'ui.json'); const u = JSON.parse(fs.readFileSync(f));
const step = async (n, fn) => { try { const r = await fn(); console.log('ok', n, r ?? ''); return r; } catch (e) { console.log('SEED-FAIL', n, e.message.slice(0, 200)); } };
(async () => {
    await L.connect();
    const ses = (x, role, name, extra) => ({ _id: x.id, id: x.id, token: x.token, role, name, mobile: x.mobile, status: 'verified', kycVerified: true, ...extra });
    await step('sewak', async () => { const s = await partner({ vendorType: u.cat, providerCategory: 'sewak', ownerName: 'Suresh', shopName: 'Suresh Sewak', is24x7: true, location: { type: 'Point', coordinates: [75.8577, 22.7196] } }); u.sewak = ses(s, 'provider', 'Suresh', { providerCategory: 'sewak' }); });
    await step('supervisor', async () => { u.supervisor = ses(await staff('supervisor'), 'supervisor', 'Supervisor'); });
    await step('employee', async () => { u.employee = ses(await staff('employee'), 'employee', 'Employee'); });
    await step('trainer', async () => { const c = await M('TrainingCenter').create({ name: 'Indore Centre', address: 'MG Road', contactNumber: '7100000001', cities: ['Indore'], city: 'Indore', capacity: 20, isActive: true }); const t = await M('Trainer').create({ name: 'Tarun', mobile: '7100000002', password: 'Secret12', trainingCenter: c._id, categories: [u.cat] }); const l = await http('POST', '/trainer/login', { body: { mobile: '7100000002', password: 'Secret12' } }); if (!l.body.token) throw Error(JSON.stringify(l.body)); u.trainer = { token: l.body.token, trainer: l.body }; u.centre = c._id; });
    fs.writeFileSync(f, JSON.stringify(u)); process.exit(0);
})();
