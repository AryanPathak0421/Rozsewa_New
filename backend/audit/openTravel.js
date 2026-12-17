// An open request (no partner chosen): is the travel charge in the bill once a partner accepts?
const L = require('./lib'); const u = require('./ui.json');
(async () => {
    await L.connect();
    const s = await L.M('Service').findOne({ providerId: u.ravi.id, name: 'Deep Clean' }).lean();
    const r = await L.http('POST', '/bookings', { token: u.other.token, body: {
        serviceName: 'Deep Clean', serviceId: String(s._id), items: [{ id: String(s._id), qty: 1 }], totalAmount: 1,
        address: 'Flat 4, Rose Apts, MG Road, Indore, MP', location: { type: 'Point', coordinates: [75.8577, 22.7196] },
        paymentMode: 'after', bookingDate: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10), bookingTime: '16:00'
    } });
    const id = r.body.booking?._id;
    if (!id) { console.log(r.code, r.body); process.exit(1); }
    const show = async () => {
        const b = await L.M('Booking').findById(id).lean();
        return `${b.status} total ${b.totalAmount} base ${b.baseServiceAmount} gst+fee ${b.gstAmount + b.platformFee} travel ${b.travelCharge?.amount} ${b.travelCharge?.status}`;
    };
    console.log(await show());
    const a = await L.http('PATCH', `/bookings/${id}/status`, { token: u.ravi.token, body: { status: 'confirmed' } });
    console.log(a.code, await show());
    process.exit(0);
})();
