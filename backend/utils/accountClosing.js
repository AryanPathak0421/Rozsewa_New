const ON_THE_JOB = ['confirmed', 'on_the_way', 'started'];
const INSTA_OVER = ['PAYMENT_COMPLETED', 'CLOSED', 'CANCELLED'];

/**
 * What has to be finished before an account can be deleted, or null.
 *
 * Deleting used to go through whatever was open: a partner could leave with
 * dues unpaid, or lose earnings nobody had paid out, and the other side of a
 * job was left with someone who no longer existed.
 */
const reasonToKeepAccount = async (account, isProvider) => {
    const Booking = require('../models/Booking');
    const InstaJob = require('../models/InstaJob');
    const mine = isProvider ? { providerId: account._id } : { userId: account._id };

    if (await Booking.exists({ ...mine, status: { $in: ON_THE_JOB } })
        || await InstaJob.exists({ ...(isProvider ? mine : { customerId: account._id }), status: { $nin: INSTA_OVER } })) {
        return 'You have a job in progress. Please finish or cancel it first.';
    }

    if (!isProvider) {
        const unpaid = await Booking.exists({ ...mine, status: 'completed', paymentMode: 'now', paymentStatus: 'pending' });
        return unpaid ? 'You have an unpaid bill. Please pay it first.' : null;
    }

    const { Wallet } = require('../models/Wallet');
    const { MIN_WITHDRAWAL } = require('../controllers/withdrawalController');
    const wallet = await Wallet.findOne(mine).select('balance availableBalance').lean();
    if (wallet?.balance < 0 || await require('../models/KitDue').exists({ sewakId: account._id, status: 'active' })) {
        return 'You have dues to pay to RozSewa. Please clear them first.';
    }
    if ((wallet?.availableBalance || 0) >= MIN_WITHDRAWAL
        || await Booking.exists({ ...mine, onlinePayoutHeld: true })
        || await require('../models/Withdrawal').exists({ ...mine, status: 'pending' })) {
        return 'You still have earnings to receive. Please withdraw them and wait for the payout first.';
    }
    return null;
};

/** Requests nobody has accepted yet are cancelled along with the account. */
const cancelOpenRequests = async (account, isProvider) => {
    const Booking = require('../models/Booking');
    const open = await Booking.find({ [isProvider ? 'providerId' : 'userId']: account._id, status: 'pending' });
    for (const booking of open) {
        booking.status = 'cancelled';
        booking.cancelledBy = isProvider ? 'provider' : 'user';
        booking.cancellationReason = isProvider ? 'The partner is no longer on RozSewa.' : 'The customer closed their account.';
        await booking.save();
    }
};

module.exports = { reasonToKeepAccount, cancelOpenRequests };
