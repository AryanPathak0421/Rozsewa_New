// Leftover questions: default Sewak password, a plain admin without permissions, Bazaar listing, who is told about a supervisor's 401.
const fs = require('fs'), path = require('path'); const L = require('./lib'); const { M, http, staff, partner } = L; const f = path.join(__dirname, 'ui.json'); const u = JSON.parse(fs.readFileSync(f));
(async () => {
    await L.connect(); const base = { vendorType: u.cat, city: 'Indore', state: 'MP', address: 'MG Road', subServices: ['Deep Clean'] };
    const m = '7' + String(Date.now()).slice(-9); const r = await http('POST', '/provider/register-sewak', { body: { ...base, mobile: m, ownerName: 'No Pass' } }); const l = await http('POST', '/provider/login', { body: { mobile: m, identifier: m, password: '123456' } }); console.log('sewak no password', r.code, 'login 123456', l.code);
    const m2 = '8' + String(Date.now()).slice(-9); const q = await http('POST', '/provider/register', { body: { ...base, mobile: m2, ownerName: 'No Pass', shopName: 'X', otpVerified: false } }); const l2 = await http('POST', '/provider/login', { body: { mobile: m2, identifier: m2, password: '123456' } }); console.log('partner no password', q.code, JSON.stringify(q.body).slice(0, 80), 'login 123456', l2.code);
    const a = await staff('admin'); u.plainAdmin = { _id: a.id, id: a.id, token: a.token, role: 'admin', name: 'Plain', mobile: a.mobile }; const s = await staff('supervisor'); u.supervisor2 = { _id: s.id, id: s.id, token: s.token, role: 'supervisor', name: 'Sup', mobile: s.mobile };
    for (const p of ['/admin/employees?view=employee&page=1&limit=20', '/admin/employees/stats', '/admin/stats', '/admin/withdrawals?limit=1', '/admin/emergency']) console.log('supervisor', p, (await http('GET', p, { token: s.token })).code);
    console.log('bazaar ads', JSON.stringify(await M('BazaarAd').aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])));
    fs.writeFileSync(f, JSON.stringify(u)); fs.copyFileSync(f, path.join(__dirname, '../../frontend/dist-audit/audit-ui.json')); process.exit(0);
})();
