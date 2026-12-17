const mongoose = require('mongoose');
const { Wallet, Transaction } = require('../models/Wallet');

const money = (n) => Math.round(Number(n) * 100) / 100;
const ref = (booking) => `Booking #${String(booking._id).slice(-6)}`;

/**
 * A customer's wallet (recharges, compensation) used towards a booking.
 *
 * The bill is lowered by what was used, so every screen shows what is left to
 * pay. RozSewa already holds the wallet money, so the partner is still paid on
 * the full value, the way it is with coins (see verifyEndOTP).
 */

/** Takes up to `bill` from the wallet and returns how much was taken. */
const take = async (userId, bill) => {
    for (let tries = 0; tries < 5; tries += 1) {
        const wallet = await Wallet.findOne({ userId }).select('balance').lean();
        const amount = money(Math.min(Number(wallet?.balance) || 0, bill));
        if (!(amount > 0)) return 0;
        // Only if it is still there: two bookings cannot spend the same money.
        const taken = await Wallet.updateOne(
            { userId, balance: { $gte: amount } },
            { $inc: { balance: -amount }, $set: { updatedAt: new Date() } }
        );
        if (taken.modifiedCount) return amount;
    }
    return 0;
};

/** For a booking that was never made. */
const putBack = (userId, amount) => Wallet.updateOne({ userId }, { $inc: { balance: amount } });

const record = (booking) => Transaction.create({
    userId: booking.userId,
    title: `Used for ${booking.serviceName}`,
    amount: booking.walletPaid,
    type: 'debit',
    status: 'completed',
    bookingId: booking._id,
    description: ref(booking)
});

/** A cancelled booking gives the wallet money back, once. */
const returnForCancelled = async (bookingId) => {
    const Booking = require('../models/Booking');
    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            const booking = await Booking.findOneAndUpdate(
                { _id: bookingId, status: 'cancelled', walletPaid: { $gt: 0 }, walletReturned: { $ne: true } },
                { $set: { walletReturned: true } },
                { new: true, session }
            );
            if (!booking) return;
            await Wallet.updateOne(
                { userId: booking.userId },
                { $inc: { balance: booking.walletPaid }, $set: { updatedAt: new Date() } },
                { session, upsert: true }
            );
            await Transaction.create([{
                userId: booking.userId,
                title: `Returned: ${booking.serviceName}`,
                amount: booking.walletPaid,
                type: 'credit',
                status: 'completed',
                bookingId: booking._id,
                description: `${ref(booking)} was cancelled`
            }], { session });
        });
    } finally {
        await session.endSession();
    }
};

module.exports = { take, putBack, record, returnForCancelled };
