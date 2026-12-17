/**
 * Adds to (or takes from) a wallet in the database itself.
 *
 * Reading a balance, changing it and saving it back loses whatever another
 * request added in between. Returns the wallet as it now stands.
 *
 * `owner` is { providerId } or { userId }; `field` is 'balance' (prepaid money
 * and dues) or 'availableBalance' (earnings that can be withdrawn).
 */
const addToWallet = async (owner, field, amount) => {
    const { Wallet } = require('../models/Wallet');
    const wallet = await Wallet.findOneAndUpdate(
        owner,
        { $inc: { [field]: amount }, $set: { updatedAt: new Date() } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    if (owner.providerId) {
        await require('../models/Provider').updateOne({ _id: owner.providerId }, { $set: { walletBalance: wallet.balance } });
        require('../config/socket').emitToProvider(owner.providerId, 'WALLET_UPDATED', { balance: wallet.balance });
    }
    return wallet;
};

module.exports = addToWallet;
