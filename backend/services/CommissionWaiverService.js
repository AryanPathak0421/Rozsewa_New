const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const FreeTrial = require('./strategies/FreeTrialStrategy');

const round = (n) => Math.round(n * 100) / 100;

/**
 * Gives a partner back the commission taken on one finished booking, for a
 * job that should have been free.
 *
 * The money goes back where it was taken from: paid online, the payout was
 * short, so it is added to withdrawable earnings; on a cash job it was added
 * to the dues, so the dues come down (or, if those dues were since paid from
 * earnings, back to earnings). With the online bill still unpaid
 * nothing has moved, and HeldPayoutService will pay the corrected amount.
 *
 * If the partner has a free service left this uses it, as the job would have;
 * otherwise it is recorded as a waiver. The booking, wallet and ledger are one
 * transaction claimed on the commission itself, so it can only happen once.
 */
const waiveCommission = async (bookingId, { by, reason } = {}) => {
    const { Wallet, Transaction } = require('../models/Wallet');
    const FinancialLedger = require('../models/FinancialLedger');
    const Provider = require('../models/Provider');

    const session = await mongoose.startSession();
    try {
        let result = null;
        await session.withTransaction(async () => {
            result = null;
            const booking = await Booking.findOne({ _id: bookingId, status: 'completed', adminCommission: { $gt: 0 } }).session(session);
            if (!booking) return;
            const provider = await Provider.findById(booking.providerId).session(session);
            if (!provider) return;

            const amount = booking.adminCommission;
            const free = !booking.leadId && (await FreeTrial.of(provider)).left > 0;
            const source = free ? 'FREE_TRIAL' : 'WAIVER';
            const snap = booking.commissionSnapshot || {};
            await Booking.updateOne({ _id: booking._id }, { $set: {
                adminCommission: 0,
                providerPayout: round((booking.providerPayout || 0) + amount),
                commissionStatus: source.toLowerCase(),
                commissionWaived: { amount, at: new Date(), by, reason, previousStatus: booking.commissionStatus },
                'commissionSnapshot.commissionSource': source,
                'commissionSnapshot.waiverApplied': !free,
                'commissionSnapshot.commissionPercentage': 0,
                'commissionSnapshot.commissionAmount': 0,
                'commissionSnapshot.platformEarnings': 0,
                'commissionSnapshot.providerEarnings': round((snap.providerEarnings || 0) + amount),
                'commissionSnapshot.netPlatformEarnings': -(snap.platformSubsidy || 0)
            } }, { session });
            if (free) await Provider.updateOne({ _id: provider._id }, { $inc: { 'freeTrial.usedServices': 1 } }, { session });

            if (!booking.onlinePayoutHeld) {
                let toEarnings = amount;
                if (booking.paymentMode !== 'now') {
                    // Dues still open come down first. Of the rest, what was
                    // taken from earnings for dues since this job goes back there.
                    const before = await Wallet.findOne({ providerId: provider._id }).session(session).lean();
                    const beyondDues = Math.max(0, round(amount - Math.max(0, -(before?.balance || 0))));
                    const taken = await require('./DuesSettlementService').takenSince(provider._id, booking.completedAt || booking.updatedAt, session);
                    toEarnings = Math.min(beyondDues, taken);
                }
                const parts = { availableBalance: toEarnings, balance: round(amount - toEarnings) };
                const wallet = await Wallet.findOneAndUpdate({ providerId: provider._id },
                    { $inc: parts, $set: { updatedAt: new Date() } }, { new: true, upsert: true, session });
                const ref = `#${String(booking._id).slice(-6)}`;
                const rows = Object.entries(parts).filter(([, part]) => part > 0);
                await FinancialLedger.create(rows.map(([field, part], i) => ({
                    transactionId: `COMBACK-${booking._id}${i ? '-2' : ''}`, booking: booking._id, provider: provider._id, ledgerType: 'ADJUSTMENT',
                    amount: part, previousBalance: round(wallet[field] - part), newBalance: wallet[field],
                    description: `Commission returned for booking ${ref}`,
                    metadata: { paymentMode: booking.paymentMode, reason, by, duesReturned: field === 'availableBalance' && booking.paymentMode !== 'now' }
                })), { session, ordered: true });
                await Transaction.create([{
                    providerId: provider._id, title: `Commission Returned: ${booking.serviceName}`, amount, type: 'credit',
                    status: 'completed', bookingId: booking._id, description: `Booking ID ${ref}`
                }], { session });
                await Provider.updateOne({ _id: provider._id }, { $set: { walletBalance: wallet.balance } }, { session });
                result = { balance: wallet.balance };
            }
            result = { ...result, amount, free, held: !!booking.onlinePayoutHeld, booking, providerId: provider._id };
        });
        if (result && !result.held) await require('./DuesSettlementService').settleDues(result.providerId);
        return result;
    } finally {
        await session.endSession();
    }
};

module.exports = { waiveCommission };
