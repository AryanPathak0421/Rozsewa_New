const PaymentOrder = require('../models/PaymentOrder');

/**
 * Extras the customer approved during the job (parts, added work). Night and
 * travel charges are listed beside them but are already inside totalAmount.
 */
const approvedExtras = (booking) => (booking.extraCharges || [])
    .filter(c => c.status !== 'declined' && c.status !== 'pending'
        && !String(c.item || '').includes('Night Charge') && !String(c.item || '').includes('Travel Charge'))
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

/**
 * How much of those extras was really paid online, so the partner is owed it.
 *
 * Worked out from what the gateway collected, because extras can be approved
 * after the bill was paid and those have not been paid by anyone yet.
 * Orders marked extrasOnly were raised for extras alone (the bill was paid).
 */
const extrasPaidOnline = async (booking) => {
    const extras = approvedExtras(booking);
    if (booking.paymentMode !== 'now' || !(extras > 0)) return 0;
    const orders = await PaymentOrder.find({ bookingId: booking._id, purpose: 'booking', consumedBy: { $ne: null } })
        .select('amount meta').lean();
    const collected = (only) => orders.filter(o => !!o.meta?.extrasOnly === only)
        .reduce((sum, o) => sum + Number(o.amount) - (Number(o.meta?.tipAmount) || 0), 0);
    const beyondBill = Math.max(0, collected(false) - Number(booking.totalAmount) - (Number(booking.welfareFundAmount) || 0));
    return Math.round(Math.min(extras, beyondBill + collected(true)) * 100) / 100;
};

/** What a booking's online bill comes to, extras included. The Welfare Fund gift rides on top of totalAmount. */
const bookingPayable = (booking) =>
    Number(booking.totalAmount) + Number(booking.welfareFundAmount || 0) + approvedExtras(booking);

/** Extras approved after the bill was paid online, which nobody has paid yet. */
const extrasDue = async (booking) => (booking.paymentMode === 'now' && booking.paymentStatus === 'paid' && approvedExtras(booking) > 0
    ? Math.round((approvedExtras(booking) - await extrasPaidOnline(booking)) * 100) / 100 : 0);

/** What the customer can pay online for this booking right now; 0 when there is nothing. */
const payableOnline = async (booking) => {
    if (booking.paymentMode !== 'now' || !['confirmed', 'on_the_way', 'started', 'completed'].includes(booking.status)) return 0;
    if (booking.paymentStatus === 'paid') return extrasDue(booking);
    return booking.paymentStatus === 'refunded' ? 0 : bookingPayable(booking);
};

module.exports = { approvedExtras, extrasPaidOnline, bookingPayable, extrasDue, payableOnline };
