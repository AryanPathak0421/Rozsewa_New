// After 07 and 08: wallet money, a Bazaar ad and staff of each kind, for checking the second round of fixes by hand.
const fs = require('fs'), path = require('path'); const L = require('./lib'); const { M, http, staff } = L;
const f = path.join(__dirname, 'ui.json'); const u = JSON.parse(fs.readFileSync(f));
(async () => {
    await L.connect();
    const ses = (x, role, name) => ({ _id: x.id, id: x.id, token: x.token, role, name, mobile: x.mobile });
    u.plainAdmin = ses(await staff('admin'), 'admin', 'Plain');
    await M('Wallet').Wallet.updateOne({ userId: u.customer.id }, { $set: { balance: 250 } }, { upsert: true });
    const cat = await M('BazaarCategory').create({ name: 'Electronics' }).catch(() => null);
    await M('BazaarAd').collection.insertOne({
        userId: new L.mongoose.Types.ObjectId(u.customer.id), sellerId: new L.mongoose.Types.ObjectId(u.customer.id), title: 'Purana fridge', description: 'Chalu haalat mein, thoda purana',
        price: 2500, images: [], status: 'live', categoryId: cat?._id, createdAt: new Date(), updatedAt: new Date()
    });
    fs.writeFileSync(f, JSON.stringify(u));
    fs.copyFileSync(f, path.join(__dirname, '../../frontend/dist-audit/audit-ui.json'));
    console.log('ready', (await http('GET', '/bazaar/my-ads', { token: u.customer.token })).body.count);
    process.exit(0);
})().catch(e => { console.log(e.message); process.exit(1); });
