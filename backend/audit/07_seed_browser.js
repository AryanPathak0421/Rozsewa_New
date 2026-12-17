// Seeds the scratch database for a hands-on browser run. Logins go to audit/ui.json (never committed).
const L = require('./lib'); const { M, http, signup, staff, partner } = L;
(async () => {
    await L.connect();
    await L.mongoose.connection.dropDatabase();
    for (const f of require('fs').readdirSync(require('path').join(__dirname, '../models'))) require('../models/' + f);
    for (const m of Object.values(L.mongoose.models)) { await m.createCollection().catch(() => {}); await m.syncIndexes(); }
    const cat = await M('Category').create({ name: 'Cleaning', gstPercent: 18, platformFee: 10, services: [{ name: 'Deep Clean', basePrice: 1000 }, { name: 'Sofa Clean', basePrice: 500 }] });
    const plumb = await M('Category').create({ name: 'Plumbing', services: [{ name: 'Tap Repair', basePrice: 300 }] });
    const lead = await M('Category').create({ name: 'Interior', businessModel: 'lead', defaultLeadPrice: 100 });
    const c = await signup('Asha Verma'), c2 = await signup('Meena Das'), a = await staff('superadmin');
    const p = await partner({ vendorType: cat._id, ownerName: 'Ravi Kumar', shopName: 'Ravi Cleaners', is24x7: true });
    const pl = await partner({ vendorType: plumb._id, ownerName: 'Pankaj', shopName: 'Pankaj Plumbers' });
    const li = await partner({ vendorType: lead._id, ownerName: 'Isha', shopName: 'Isha Interiors', freeTrial: { usedServices: 3 } });
    await M('Wallet').Wallet.create({ providerId: li.id, balance: 500, availableBalance: 0 });
    for (const [name, price] of [['Deep Clean', 1000], ['Sofa Clean', 500]]) await M('Service').create({ providerId: p.id, name, category: 'Cleaning', categoryId: cat._id, price, serviceType: ['home'], description: name });
    await M('Coupon').create({ code: 'SAVE100', discount: '100', expiryDate: new Date(Date.now() + 5 * 864e5), maxUsage: 1 });
    const help = await M('InstaService').create({ name: 'Helper', pricingType: 'per_hour', sewakRate: 150, minRate: 100, maxRate: 300, availableFor: ['partner'] });
    await http('PUT', '/insta/provider/services', { token: p.token, body: { services: [{ serviceId: help._id, rate: 200 }] } });
    const loc = { type: 'Point', coordinates: [75.8577, 22.7196] };
    await M('User').updateMany({ _id: { $in: [c.id, c2.id] } }, { $set: { city: 'Indore', state: 'MP', location: loc, addresses: [{ label: 'Home', address: 'Flat 4, Rose Apts, MG Road, Indore, MP', location: loc }] } });
    const ses = (x, role, name) => ({ _id: x.id, id: x.id, token: x.token, role, name, mobile: x.mobile, providerCategory: 'partner', status: 'verified', kycVerified: true });
    require('fs').writeFileSync(require('path').join(__dirname, 'ui.json'), JSON.stringify({
        customer: ses(c, 'customer', 'Asha Verma'), other: ses(c2, 'customer', 'Meena Das'), admin: ses(a, 'superadmin', 'Admin'),
        ravi: ses(p, 'provider', 'Ravi Kumar'), pankaj: ses(pl, 'provider', 'Pankaj'), isha: ses(li, 'provider', 'Isha'), leadCategory: lead._id, cat: cat._id
    }));
    console.log('seeded'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
