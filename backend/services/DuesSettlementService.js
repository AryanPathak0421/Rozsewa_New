const mongoose = require('mongoose');
const crypto = require('crypto');
const Setting = require('../models/Setting');
const { Wallet, Transaction } = require('../models/Wallet');

/**
 * Takes what a partner owes RozSewa out of what they can withdraw.
 *
 * `balance` below zero is the dues: cash commission, penalties and kit
 * instalments together. `availableBalance` is earnings. When a partner has
 * both, the smaller of the two moves across, so earnings never go below zero
 * and any dues left wait for the next earnings.
 *
 * Off until an admin allows it (Commission & Settlements -> Cash Limit), where
 * they first see whose dues it would take.
 */
const KEY = 'auto_dues_settlement';
const TITLE = 'Dues Paid from Earnings';
const KIND = 'dues_settlement';

const round = (n) => Math.round(n * 100) / 100;
const OWES_AND_HAS = { providerId: { $ne: null }, balance: { $lt: 0 }, availableBalance: { $gt: 0 } };
const cutOf = (w) => Math.max(0, round(Math.min(-(w.balance || 0), w.availableBalance || 0)));

const isAllowed = async () => (await Setting.findOne({ key: KEY }).lean())?.value?.enabled === true;

const settle = async (providerId) => {
    const FinancialLedger = require('../models/FinancialLedger');
    const Provider = require('../models/Provider');
    // Most calls find nothing to do; only then is a transaction worth opening.
    if (!await Wallet.exists({ ...OWES_AND_HAS, providerId })) return 0;

    const session = await mongoose.startSession();
    let cut = 0, balance = 0, earnings = 0;
    try {
        await session.withTransaction(async () => {
            cut = 0;
            const wallet = await Wallet.findOne({ ...OWES_AND_HAS, providerId }).session(session).lean();
            const take = wallet ? cutOf(wallet) : 0;
            if (take <= 0) return;
            balance = round(wallet.balance + take);
            earnings = round(wallet.availableBalance - take);
            // Matched on the figures just read, so nothing moved in between is lost.
            const moved = await Wallet.updateOne(
                { _id: wallet._id, balance: wallet.balance, availableBalance: wallet.availableBalance },
                { $set: { balance, availableBalance: earnings, updatedAt: new Date() } }, { session });
            if (!moved.modifiedCount) return;

            await FinancialLedger.create([{
                transactionId: `DUES-${crypto.randomUUID()}`, provider: providerId, ledgerType: 'DUES_SETTLEMENT',
                amount: take, previousBalance: wallet.balance, newBalance: balance,
                description: `Dues of ₹${take} paid from earnings`,
                metadata: { earningsBefore: wallet.availableBalance, earningsAfter: earnings }
            }], { session });
            await Transaction.create([{
                providerId, title: TITLE, kind: KIND, amount: take, type: 'debit', status: 'completed',
                description: balance < 0 ? `Moved from your withdrawable earnings. ₹${-balance} still due` : 'Moved from your withdrawable earnings. No dues left'
            }], { session });
            await Provider.updateOne({ _id: providerId }, { $set: { walletBalance: balance } }, { session });
            cut = take;
        });
    } finally {
        await session.endSession();
    }
    if (!cut) return 0;

    try {
        require('../config/socket').emitToProvider(providerId, 'WALLET_UPDATED', { balance });
        await require('../config/notificationService').notifyUser({
            userId: providerId, userRole: 'provider', type: 'payment', title: 'Dues paid from your earnings',
            message: `₹${cut} of your RozSewa dues was paid from your earnings. Available to withdraw: ₹${earnings}.${balance < 0 ? ` Still due: ₹${-balance}.` : ''}`,
            data: { type: 'wallet', link: '/provider/wallet' }
        });
    } catch (err) {
        console.error('[Dues] notice failed:', err.message);
    }
    return cut;
};

/**
 * Settles one partner, if allowed. Returns what was taken.
 *
 * Never throws: it runs after the job, payout or penalty has been recorded,
 * and must not fail that. The daily sweep takes whatever is missed.
 */
const settleDues = async (providerId) => {
    try {
        return await isAllowed() ? await settle(providerId) : 0;
    } catch (err) {
        console.error(`[Dues] Partner ${providerId} could not be settled:`, err.message);
        return 0;
    }
};

/** Settles every partner who has both. Returns the total taken. */
const sweepDues = async () => {
    if (!await isAllowed()) return 0;
    let total = 0;
    for (const id of await Wallet.distinct('providerId', OWES_AND_HAS)) total += await settleDues(id);
    return round(total);
};

/** How much was moved out of this partner's earnings since then, less what was already given back there. */
const takenSince = async (providerId, since, session) => {
    const FinancialLedger = require('../models/FinancialLedger');
    const [sum] = await FinancialLedger.aggregate([
        { $match: { provider: providerId, createdAt: { $gte: since },
            $or: [{ ledgerType: 'DUES_SETTLEMENT' }, { ledgerType: 'ADJUSTMENT', 'metadata.duesReturned': true }] } },
        { $group: { _id: null, net: { $sum: { $cond: [{ $eq: ['$ledgerType', 'DUES_SETTLEMENT'] }, '$amount', { $multiply: ['$amount', -1] }] } } } }
    ]).session(session);
    return Math.max(0, round(sum?.net || 0));
};

// @desc    Is it on, and whose dues would be taken right now
// @route   GET /api/admin/settings/auto-dues
// @access  Private/Admin
const getAutoDues = async (req, res) => {
    try {
        const wallets = await Wallet.find(OWES_AND_HAS).select('providerId balance availableBalance')
            .populate('providerId', 'shopName ownerName vendorCode').lean();
        const partners = wallets.map(w => ({
            name: w.providerId?.shopName || w.providerId?.ownerName || 'Partner', vendorCode: w.providerId?.vendorCode || '',
            dues: round(-w.balance), earnings: round(w.availableBalance), cut: cutOf(w)
        })).filter(p => p.cut > 0).sort((a, b) => b.cut - a.cut);
        res.json({ enabled: await isAllowed(), total: round(partners.reduce((s, p) => s + p.cut, 0)), partners });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Allow or stop taking dues from earnings; allowing it settles everyone now
// @route   PUT /api/admin/settings/auto-dues
// @access  Private/Admin
const setAutoDues = async (req, res) => {
    try {
        const { enabled } = req.body || {};
        if (typeof enabled !== 'boolean') return res.status(400).json({ message: 'Choose on or off.' });
        await Setting.findOneAndUpdate({ key: KEY }, { value: { enabled }, updatedAt: Date.now() }, { upsert: true });
        const cutTotal = enabled ? await sweepDues() : 0;
        await require('../models/AuditLog').create({
            actionType: 'AUTO_DUES_SETTLEMENT', entityType: 'ADMIN', entityId: req.user._id, entityName: `Dues from earnings: ${enabled ? 'on' : 'off'}`,
            verifiedBy: req.user._id, verifiedByName: req.user.name || 'Admin', verifiedByRole: req.user.role || 'admin', details: { enabled, cutTotal }
        }).catch(e => console.error('[Dues] audit log failed:', e.message));
        res.json({ enabled, cutTotal });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = { TITLE, KIND, isAllowed, settleDues, sweepDues, takenSince, getAutoDues, setAutoDues };
