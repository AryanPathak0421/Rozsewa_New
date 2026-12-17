// After 07_seed_browser: one finished cash job with a note, and one bargain waiting for the partner.
const L = require('./lib'); const { M, http } = L; const u = require('./ui.json');
(async () => {
    await L.connect();
    const s = await M('Service').find({ providerId: u.ravi.id }).lean();
    const svc = (n) => s.find(x => x.name === n);
    const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
    const make = async (name, extra) => {
        const x = svc(name);
        const r = await http('POST', '/bookings', { token: u.customer.token, body: { providerId: u.ravi.id, serviceName: `${name} (Standard Service)`, serviceId: String(x._id), items: [{ id: String(x._id), qty: 1 }], totalAmount: x.price, address: 'Flat 4, Rose Apts, MG Road, Indore, MP', location: { type: 'Point', coordinates: [75.8577, 22.7196] }, paymentMode: 'after', ...extra } });
        if (!r.body.booking) throw new Error(JSON.stringify(r.body));
        return r.body.booking._id;
    };
    const st = (id, body) => http('PATCH', `/bookings/${id}/status`, { token: u.ravi.token, body });
    const get = (id) => M('Booking').findById(id).lean();
    const a = await make('Deep Clean', { bookingDate: day(1), bookingTime: '11:00', customerNotes: 'Blue gate, ring twice' });
    await st(a, { status: 'confirmed' }); await st(a, { status: 'on_the_way' });
    await http('POST', `/bookings/${a}/start`, { token: u.ravi.token, body: { otp: (await get(a)).startOTP } });
    await st(a, { status: 'completed' });
    const e = await http('POST', `/bookings/${a}/complete`, { token: u.ravi.token, body: { otp: (await get(a)).endOTP } });
    const b = await make('Sofa Clean', { bookingDate: day(2), bookingTime: '15:00', customerOffer: 350 });
    const c = await make('Deep Clean', { bookingDate: day(3), bookingTime: '12:00', customerNotes: 'Use the side door' });
    await st(c, { status: 'confirmed' });
    for (const id of [a, b, c]) { const x = await get(id); console.log(x.status, x.totalAmount, x.customerOffer, x.travelCharge.amount, x.gstAmount, x.platformFee); }
    console.log(e.code); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
