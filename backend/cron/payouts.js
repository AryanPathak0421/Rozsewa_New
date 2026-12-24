const cron = require('node-cron');
const { Wallet } = require('../models/Wallet');
const Provider = require('../models/Provider');
const Booking = require('../models/Booking');
const Setting = require('../models/Setting');

// Helper to get config
const getConfig = async () => {
    let config;
    try {
        const configData = await Setting.findOne({ key: 'partner_program_config' });
        if (configData) config = JSON.parse(configData.value);
    } catch (err) {}
    return config || { attendance: { requiredDays: 30 } };
};

// 1. Weekly Payout Processor (Every Monday at 12:00 AM)
const MIN_WEEKLY_PAYOUT = 500;

/**
 * Raises a payout request for each partner's withdrawable earnings
 * (availableBalance), holding the money exactly as a manual request does.
 *
 * This used to request `balance` — prepaid money and cash dues, not earnings —
 * without holding anything, again every Monday.
 */
const runWeeklyPayouts = async () => {
    const mongoose = require('mongoose');
    const { Transaction } = require('../models/Wallet');
    const Withdrawal = require('../models/Withdrawal');
    const KitDue = require('../models/KitDue');

    const wallets = await Wallet.find({ providerId: { $ne: null }, availableBalance: { $gte: MIN_WEEKLY_PAYOUT } })
        .select('providerId').lean();
    let created = 0;
    for (const { providerId } of wallets) {
        const session = await mongoose.startSession();
        try {
            // Same conditions as a manual withdrawal.
            const provider = await Provider.findById(providerId).select('kycVerified bankDetails').lean();
            if (!provider?.kycVerified || !provider.bankDetails?.accountNumber) continue;
            // Dues first; the payout is what is left, if that is still enough.
            await require('../services/DuesSettlementService').settleDues(providerId);
            const { availableBalance: amount, balance } = await Wallet.findOne({ providerId }).select('availableBalance balance').lean();
            if (amount < MIN_WEEKLY_PAYOUT) continue;
            if (balance < 0 && await KitDue.exists({ sewakId: providerId, status: 'active' })) continue;
            if (await Withdrawal.exists({ providerId, status: 'pending' })) continue;

            let raised = false;
            await session.withTransaction(async () => {
                raised = false;
                const held = await Wallet.findOneAndUpdate(
                    { providerId, availableBalance: { $gte: amount } },
                    { $inc: { availableBalance: -amount }, $set: { updatedAt: new Date() } },
                    { new: true, session }
                );
                if (!held) return;
                const [withdrawal] = await Withdrawal.create([{ providerId, amount, bankDetails: provider.bankDetails }], { session });
                await Transaction.create([{
                    providerId,
                    title: 'Withdrawal Requested',
                    amount,
                    type: 'debit',
                    status: 'pending',
                    withdrawalId: withdrawal._id,
                    description: `Weekly payout to linked bank account ending in ${String(provider.bankDetails.accountNumber).slice(-4)}`
                }], { session });
                raised = true;
            });
            if (raised) created += 1;
        } catch (err) {
            console.error(`Weekly payout failed for provider ${providerId}:`, err.message);
        } finally {
            await session.endSession();
        }
    }
    return created;
};

cron.schedule('0 0 * * 1', async () => {
    try {
        console.log(`Weekly payout cron: ${await runWeeklyPayouts()} request(s) raised.`);
    } catch (err) {
        console.error('Error in weekly payout cron:', err);
    }
});

// 1b. Retry payouts of paid bookings that could not be settled at the time (hourly)
cron.schedule('20 * * * *', async () => {
    try {
        await require('../services/HeldPayoutService').sweepHeldPayouts();
    } catch (err) {
        console.error('Error in held payout sweep:', err);
    }
    try {
        await require('../services/BookingRefundService').sweepRefunds();
    } catch (err) {
        console.error('Error in refund sweep:', err);
    }
});

// 1c. Dues taken from earnings: anything missed when the money moved (daily, 1:30 AM)
cron.schedule('30 1 * * *', () => require('../services/DuesSettlementService').sweepDues()
    .catch(err => console.error('Error in dues sweep:', err)));

// 2. Monthly Attendance Bonus Tracker (1st of every month at 1:00 AM)
cron.schedule('0 1 1 * *', async () => {
    try {
        console.log('Running monthly attendance bonus checker...');
        const config = await getConfig();
        const providers = await Provider.find({ providerCategory: 'partner' });
        
        const daysRequired = config.attendance.requiredDays || 30;
        const targetDate = new Date();
        targetDate.setDate(targetDate.getDate() - daysRequired);

        for (const provider of providers) {
            // Find bookings for this provider in the last N days
            const recentBookings = await Booking.find({
                providerId: provider._id,
                status: 'completed',
                createdAt: { $gte: targetDate }
            });

            // Group by distinct days
            const distinctDays = new Set(
                recentBookings.map(b => b.createdAt.toISOString().split('T')[0])
            );

            provider.attendanceBonusActive = distinctDays.size >= daysRequired;
            provider.attendanceDays = distinctDays.size;
            await provider.save();
        }
        console.log('Attendance bonus check completed.');
    } catch (err) {
        console.error('Error in monthly attendance cron:', err);
    }
});

// 3. Daily Subscription Expiry Checker (Every day at 12:00 AM)
cron.schedule('0 0 * * *', async () => {
    try {
        console.log('Running daily subscription expiry checker...');
        const ProviderSubscription = require('../models/ProviderSubscription');
        const Provider = require('../models/Provider');
        
        const now = new Date();
        // Find active subscriptions that have expired
        const expiredSubs = await ProviderSubscription.find({
            status: 'active',
            endDate: { $lt: now }
        });
        
        for (const sub of expiredSubs) {
            sub.status = 'expired';
            await sub.save();
            
            // Update Provider record (legacy compatibility)
            const provider = await Provider.findById(sub.provider);
            if (provider) {
                provider.isSubscribed = false;
                provider.subscriptionExpiry = null;
                provider.subscriptionPurchaseDate = null;
                provider.subscriptionPrice = null;
                provider.subscriptionRate = null;
                provider.subscriptionType = null;
                provider.commissionRate = 10; // Default fallback
                await provider.save();
                console.log(`Expired subscription ${sub._id} for provider ${provider._id}`);
            }
        }
    } catch (err) {
        console.error('Error in subscription expiry cron:', err);
    }
});

module.exports = {
    runWeeklyPayouts,
    startCronJobs: () => {
        console.log('Partner Program Cron Jobs Initialized.');
    }
};
