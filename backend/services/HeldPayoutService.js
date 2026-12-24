const mongoose = require('mongoose');
const Booking = require('../models/Booking');

/**
 * Settles a job that was completed before its online bill was paid.
 *
 * Customers may pay after the work is done, so completion cannot wait for the
 * money, but the partner must not be credited (and able to withdraw) money
 * nobody has paid. verifyEndOTP therefore marks such a booking
 * `onlinePayoutHeld` and moves nothing; this runs once the bill is settled:
 *
 *   paid online                     -> the payout goes to withdrawable earnings
 *   collected in cash ("skip
 *   online"; paymentMode 'after')   -> the partner already holds the money, so
 *                                      only the commission is taken as dues
 *
 * Clearing the flag, the wallet and the ledger are one transaction, so calling
 * this twice (verify + webhook + the hourly sweep) settles once.
 */
const settleHeldPayout = async (bookingId) => {
    const { Wallet, Transaction } = require('../models/Wallet');
    const FinancialLedger = require('../models/FinancialLedger');
    const Provider = require('../models/Provider');

    const unpaid = await Booking.findOne({ _id: bookingId, onlinePayoutHeld: true }).lean();
    if (!unpaid) return { settled: false };
    const extras = await require('../utils/bookingExtras').extrasPaidOnline(unpaid);

    const session = await mongoose.startSession();
    try {
        let result = { settled: false };
        await session.withTransaction(async () => {
            result = { settled: false };
            const booking = await Booking.findOneAndUpdate(
                { _id: bookingId, status: 'completed', paymentStatus: 'paid', onlinePayoutHeld: true },
                { $set: { onlinePayoutHeld: false, extrasPayout: extras } },
                { new: true, session }
            );
            if (!booking) return;

            const providerId = booking.providerId;
            const ref = `#${booking._id.toString().slice(-6)}`;
            const payout = Number(booking.providerPayout) || 0;
            const commission = Number(booking.adminCommission) || 0;
            const subsidy = (Number(booking.coinDiscount) || 0) + (Number(booking.offerSubsidy) || 0);
            const online = booking.paymentMode === 'now';
            // Cash: same rule as completion — commission less what RozSewa funded.
            const cash = require('../utils/cashSettlement').cashSettlement({ commission, subsidy, walletPaid: Number(booking.walletPaid) || 0 });
            const change = online ? payout + extras : cash.toBalance;
            // Wallet money left after the commission is the partner's to withdraw.
            const toEarnings = online ? 0 : cash.toEarnings;
            const field = online ? 'availableBalance' : 'balance';

            const wallet = await Wallet.findOneAndUpdate(
                { providerId },
                { $inc: { [field]: change, ...(toEarnings > 0 && { availableBalance: toEarnings }) }, $set: { updatedAt: new Date() } },
                { new: true, upsert: true, session }
            );
            const after = wallet[field] || 0;

            await FinancialLedger.create([{
                transactionId: booking.transactionId,
                commissionTransactionId: booking.commissionTransactionId,
                booking: booking._id,
                provider: providerId,
                ledgerType: online ? 'WALLET_CREDIT' : 'COMMISSION',
                amount: change,
                previousBalance: after - change,
                newBalance: after,
                description: online
                    ? `Payout credit for booking ${ref} (paid after completion)`
                    : `Cash settlement for booking ${ref} (cash collected instead of online payment)`,
                metadata: { paymentMode: booking.paymentMode, commission, platformSubsidy: subsidy, extras: online ? extras : 0 }
            }], { session });

            if (toEarnings > 0) {
                await FinancialLedger.create([{
                    transactionId: `${booking.transactionId}-W`, commissionTransactionId: booking.commissionTransactionId,
                    booking: booking._id, provider: providerId, ledgerType: 'WALLET_CREDIT', amount: toEarnings,
                    previousBalance: wallet.availableBalance - toEarnings, newBalance: wallet.availableBalance,
                    description: `Paid from the customer's wallet for booking ${ref}, less commission`,
                    metadata: { paymentMode: booking.paymentMode, walletPaid: booking.walletPaid, commission }
                }], { session });
            }

            const rows = [];
            const row = (title, amount, type) => rows.push({
                providerId, title, amount, type, status: 'completed',
                bookingId: booking._id, description: `Booking ID ${ref}`
            });
            if (online) {
                const billedTravel = ['final', 'fallback'].includes(booking.travelCharge?.status);
                const travel = billedTravel ? (Number(booking.travelCharge.amount) || 0) : 0;
                row(`Service Earnings: ${booking.serviceName}`, payout - travel, 'credit');
                if (extras > 0) row(`Extra Charges: ${booking.serviceName}`, extras, 'credit');
                if (travel > 0) row(`Travel Charge: ${booking.serviceName}`, travel, 'credit');
            } else if (cash.owed !== 0) {
                row(cash.owed < 0 ? `Commission Deducted: ${booking.serviceName}`
                    : `${booking.walletPaid > 0 ? 'Wallet Payment Received' : 'Platform Discount Reimbursed'}: ${booking.serviceName}`,
                    Math.abs(cash.owed), cash.owed < 0 ? 'debit' : 'credit');
            }
            if (rows.length) await Transaction.create(rows, { session, ordered: true });

            await Provider.updateOne({ _id: providerId }, { $set: { walletBalance: wallet.balance } }, { session });
            result = { settled: true, providerId, balance: wallet.balance, change, online };
        });

        if (result.settled) {
            const { emitToProvider } = require('../config/socket');
            emitToProvider(result.providerId, 'WALLET_UPDATED', { balance: result.balance });
            await require('./DuesSettlementService').settleDues(result.providerId);
        }
        return result;
    } finally {
        await session.endSession();
    }
};

/**
 * Extras approved after the bill was paid, and paid once the job was already
 * settled: that money is the partner's. Credited for what `extrasPayout` does
 * not cover yet, in one transaction, so running it again adds nothing.
 */
const creditLateExtras = async (bookingId) => {
    const { Wallet, Transaction } = require('../models/Wallet');
    const FinancialLedger = require('../models/FinancialLedger');
    const PaymentOrder = require('../models/PaymentOrder');

    const settled = await Booking.findOne({ _id: bookingId, status: 'completed', onlinePayoutHeld: { $ne: true } }).lean();
    if (!settled) return;
    const orders = await PaymentOrder.find({ bookingId, 'meta.extrasOnly': true, consumedBy: { $ne: null } }).select('_id').lean();
    const before = Number(settled.extrasPayout) || 0;
    const extras = await require('../utils/bookingExtras').extrasPaidOnline(settled);
    const change = Math.round((extras - before) * 100) / 100;

    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            if (change > 0) {
                const mine = await Booking.updateOne(
                    { _id: bookingId, extrasPayout: before || { $in: [0, null] } }, { $set: { extrasPayout: extras } }, { session });
                if (!mine.modifiedCount) return;
                const { providerId } = settled;
                const ref = `#${String(bookingId).slice(-6)}`;
                const wallet = await Wallet.findOneAndUpdate({ providerId },
                    { $inc: { availableBalance: change }, $set: { updatedAt: new Date() } }, { new: true, upsert: true, session });
                await FinancialLedger.create([{
                    transactionId: `EXT-${bookingId}-${Math.round(extras * 100)}`,
                    booking: bookingId, provider: providerId, ledgerType: 'WALLET_CREDIT', amount: change,
                    previousBalance: wallet.availableBalance - change, newBalance: wallet.availableBalance,
                    description: `Extra charges for booking ${ref} (paid after completion)`,
                    metadata: { paymentMode: settled.paymentMode, extras: change }
                }], { session });
                await Transaction.create([{
                    providerId, title: `Extra Charges: ${settled.serviceName}`, amount: change, type: 'credit',
                    status: 'completed', bookingId, description: `Booking ID ${ref}`
                }], { session });
            }
            await PaymentOrder.updateMany({ _id: { $in: orders.map(o => o._id) } }, { $set: { 'meta.credited': true } }, { session });
        });
        if (change > 0) await require('./DuesSettlementService').settleDues(settled.providerId);
    } finally {
        await session.endSession();
    }
};

/** Picks up any paid booking whose settlement failed at the time. */
const sweepHeldPayouts = async () => {
    const due = await Booking.find({ onlinePayoutHeld: true, paymentStatus: 'paid', status: 'completed' })
        .select('_id').limit(200).lean();
    let settled = 0;
    for (const b of due) {
        try {
            if ((await settleHeldPayout(b._id)).settled) settled += 1;
        } catch (err) {
            console.error(`[Held payout] Booking ${b._id} could not be settled:`, err.message);
        }
    }
    const late = await require('../models/PaymentOrder').distinct('bookingId',
        { 'meta.extrasOnly': true, 'meta.credited': { $ne: true }, consumedBy: { $ne: null }, 'refund.status': null });
    for (const id of late) {
        await creditLateExtras(id).catch(err => console.error(`[Late extras] Booking ${id} could not be credited:`, err.message));
    }
    return settled;
};

module.exports = { settleHeldPayout, creditLateExtras, sweepHeldPayouts };
