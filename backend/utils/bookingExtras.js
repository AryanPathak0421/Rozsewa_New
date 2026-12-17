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
 */
const extrasPaidOnline = async (booking) => {
    const extras = approvedExtras(booking);
    if (booking.paymentMode !== 'now' || !(extras > 0)) return 0;
    const orders = await PaymentOrder.find({ bookingId: booking._id, purpose: 'booking', consumedBy: { $ne: null } })
        .select('amount meta').lean();
    const collected = orders.reduce((sum, o) => sum + Number(o.amount) - (Number(o.meta?.tipAmount) || 0), 0);
    const beyondBill = collected - Number(booking.totalAmount) - (Number(booking.welfareFundAmount) || 0);
    return Math.round(Math.max(0, Math.min(extras, beyondBill)) * 100) / 100;
};

module.exports = { approvedExtras, extrasPaidOnline };
