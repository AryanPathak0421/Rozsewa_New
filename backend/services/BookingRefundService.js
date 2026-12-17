const Razorpay = require('razorpay');
const PaymentOrder = require('../models/PaymentOrder');

/**
 * Gives a customer their money back when a booking they paid for online is
 * cancelled, to the card/UPI/bank it came from.
 *
 * Fired by the Booking model on every cancellation, whoever made it (the same
 * way coins are returned). Each payment is claimed before the gateway is asked,
 * and a full refund can only be made once on Razorpay's side too, so running
 * this again is harmless. One that fails is retried by the hourly sweep.
 */
const gateway = {
    refund: (paymentId, options) => new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
    }).payments.refund(paymentId, options)
};

// A claim this old belongs to a process that stopped half way.
const STALE_CLAIM_MS = 10 * 60 * 1000;

const refundOrder = async (order) => {
    const claimed = await PaymentOrder.findOneAndUpdate(
        {
            _id: order._id,
            $or: [
                { 'refund.status': null },
                { 'refund.status': 'failed' },
                { 'refund.status': 'processing', 'refund.at': { $lt: new Date(Date.now() - STALE_CLAIM_MS) } }
            ]
        },
        { $set: { 'refund.status': 'processing', 'refund.at': new Date(), 'refund.amount': order.amount }, $inc: { 'refund.attempts': 1 } },
        { new: true }
    );
    if (!claimed) return;

    try {
        const refund = await gateway.refund(order.consumedBy, {
            amount: Math.round(Number(order.amount) * 100),
            notes: { bookingId: String(order.bookingId), reason: 'Booking cancelled' }
        });
        await PaymentOrder.updateOne({ _id: order._id }, { $set: { 'refund.status': 'processed', 'refund.refundId': refund?.id, 'refund.at': new Date() }, $unset: { 'refund.error': 1 } });
    } catch (err) {
        const reason = err?.error?.description || err?.message || 'Refund failed';
        // Refunded already (from the Razorpay dashboard, or a lost reply).
        const done = /already.*refunded|fully refunded/i.test(reason);
        await PaymentOrder.updateOne({ _id: order._id }, { $set: { 'refund.status': done ? 'processed' : 'failed', 'refund.error': done ? undefined : reason } });
        if (!done) {
            console.error(`[Refund] Payment ${order.consumedBy} could not be refunded, will retry:`, reason);
            if (claimed.refund.attempts === 1) await tellAdmins(order, reason);
        }
    }
};

const tellAdmins = async (order, reason) => {
    try {
        const { adminRecipients } = require('../utils/adminRecipients');
        const { sendNotificationToUser } = require('../config/notificationService');
        for (const admin of await adminRecipients()) {
            await sendNotificationToUser(admin._id, 'admin', {
                title: 'Refund needs attention',
                body: `₹${order.amount} for cancelled booking #${String(order.bookingId).slice(-6)} could not be refunded yet (${reason}). It will be retried every hour.`,
                data: { type: 'payment', id: String(order.bookingId), link: '/admin/bookings' }
            });
        }
    } catch (err) {
        console.error('[Refund] Admin alert failed:', err.message);
    }
};

const refundCancelledBooking = async (bookingId) => {
    const Booking = require('../models/Booking');
    const booking = await Booking.findById(bookingId).select('status userId serviceName').lean();
    if (!booking || booking.status !== 'cancelled') return;

    const paid = { bookingId: booking._id, purpose: 'booking', consumedBy: { $ne: null } };
    for (const order of await PaymentOrder.find({ ...paid, 'refund.status': { $ne: 'processed' } }).lean()) {
        await refundOrder(order);
    }

    const orders = await PaymentOrder.find(paid).lean();
    if (!orders.length || orders.some(o => o.refund?.status !== 'processed')) return;

    const marked = await Booking.updateOne({ _id: booking._id, paymentStatus: { $ne: 'refunded' } }, { $set: { paymentStatus: 'refunded' } });
    if (!marked.modifiedCount) return;

    // A Welfare Fund gift paid with the booking went back with it.
    await require('../models/WelfareFundContribution').updateMany(
        { bookingId: booking._id, razorpayPaymentId: { $in: orders.map(o => o.consumedBy) } },
        { $set: { status: 'cancelled' } }
    );
    const total = orders.reduce((sum, o) => sum + Number(o.amount), 0);
    const { notifyUser } = require('../config/notificationService');
    notifyUser({
        userId: booking.userId,
        userRole: 'user',
        title: 'Refund started',
        message: `₹${total} for your cancelled ${booking.serviceName} booking is on its way back to your original payment method. Banks usually take 5-7 working days.`,
        type: 'payment',
        bookingId: booking._id
    }).catch(err => console.log('Refund notification failed:', err.message));
};

/** Retries refunds the gateway did not accept the first time. */
const sweepRefunds = async () => {
    const ids = await PaymentOrder.distinct('bookingId', { purpose: 'booking', 'refund.status': { $in: ['failed', 'processing'] } });
    for (const id of ids) {
        await refundCancelledBooking(id).catch(err => console.error(`[Refund] Booking ${id}:`, err.message));
    }
};

module.exports = { gateway, refundCancelledBooking, sweepRefunds };
