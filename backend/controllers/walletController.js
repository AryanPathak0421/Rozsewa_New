const { pageParams, paginate } = require('../utils/pagination');
const { Wallet, Transaction } = require('../models/Wallet');

// @desc    Get wallet and transactions (Customer or Provider)
// @route   GET /api/wallet
// @access  Private
const getWallet = async (req, res) => {
    try {
        const query = req.user.role === 'provider' ? { providerId: req.user._id } : { userId: req.user._id };

        let wallet = await Wallet.findOne(query);
        // A wallet statement grows for the life of the account, so the
        // screen gets the recent page rather than the whole ledger.
        const transactions = await paginate(
            Transaction.find(query).sort({ createdAt: -1 }),
            pageParams(req)
        );

        // Earned and spent are lifetime figures, so they are totalled over the
        // whole statement rather than by the screen over the page it holds.
        const [totals] = await Transaction.aggregate([
            // A failed row (a rejected payout) moved no money, so it is neither
            // earned nor spent.
            // Dues paid from earnings were already counted as the commission.
            { $match: { ...query, status: { $ne: 'failed' }, kind: { $ne: 'dues_settlement' } } },
            {
                $group: {
                    _id: null,
                    totalEarned: { $sum: { $cond: [{ $eq: ['$type', 'credit'] }, { $abs: '$amount' }, 0] } },
                    totalSpent: { $sum: { $cond: [{ $eq: ['$type', 'debit'] }, { $abs: '$amount' }, 0] } }
                }
            }
        ]);

        res.json({
            balance: wallet ? wallet.balance : 0,
            // The website can go live before this server does; checkout offers
            // the wallet only once it sees this.
            usableAtCheckout: req.user.role === 'customer',
            availableBalance: wallet ? wallet.availableBalance : 0,
            // Tells the partner's wallet page that earnings clear the dues.
            duesFromEarnings: req.user.role === 'provider' && await require('../services/DuesSettlementService').isAllowed(),
            transactions: transactions,
            // How many there are in total, so a statement showing one page can
            // page through the rest instead of stopping at what it was handed.
            transactionsTotal: await Transaction.countDocuments(query),
            totalEarned: Math.round((totals?.totalEarned || 0) * 100) / 100,
            totalSpent: Math.round((totals?.totalSpent || 0) * 100) / 100
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Add money / Credit to wallet
// @route   POST /api/wallet/add
// @access  Private
const addMoney = async (req, res) => {
    const { amount, title, type = 'credit' } = req.body;

    // Any signed-in account could credit its own wallet any sum here, with no
    // payment behind it. Nothing in the app calls this; a recharge goes
    // through Razorpay (/payment/order, then /payment/verify-wallet).
    if (!['admin', 'superadmin'].includes(req.user?.role)) {
        return res.status(403).json({ message: 'Add money through Recharge Wallet.' });
    }

    try {
        const query = req.user.role === 'provider' ? { providerId: req.user._id } : { userId: req.user._id };

        const amt = parseFloat(amount);
        if (isNaN(amt) || amt <= 0) {
            return res.status(400).json({ message: "Amount must be greater than 0" });
        }

        // Atomic $inc via addToWallet — reading the balance, changing it and
        // saving it back loses whatever a concurrent request added in between.
        const addToWallet = require('../utils/addToWallet');
        const wallet = await addToWallet(query, 'balance', type === 'credit' ? amt : -amt);

        const transaction = await Transaction.create({
            ...query,
            title: title || (type === 'credit' ? 'Money Added' : 'Money Debited'),
            amount: amt,
            type: type,
            status: 'completed',
        });

        // Notify User/Provider
        const { notifyUser } = require('../config/notificationService');
        await notifyUser({
            userId: req.user._id,
            userRole: req.user.role || 'user',
            title: 'Wallet Update',
            message: `₹${amt} has been ${type === 'credit' ? 'credited to' : 'debited from'} your wallet.`,
            type: 'payment'
        });

        res.json({
            balance: wallet.balance,
            transaction: transaction,
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getWallet,
    addMoney,
};
