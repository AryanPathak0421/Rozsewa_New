const money = (n) => Math.round(Number(n) * 100) / 100;

/**
 * What a job settled in cash does to the partner's two balances.
 *
 * The partner owes the commission, less what RozSewa funded (coins, offers)
 * and less what the customer had already paid from their wallet, which RozSewa
 * holds. Whatever is left over of that wallet money is the partner's own
 * earnings, so it goes where they can withdraw it; only dues, and RozSewa's
 * own discounts, move the prepaid balance.
 */
const cashSettlement = ({ commission = 0, subsidy = 0, walletPaid = 0 }) => {
    const owed = money(subsidy + walletPaid - commission); // below zero: the partner owes RozSewa
    const toEarnings = Math.max(0, Math.min(money(walletPaid), owed));
    return { owed, toEarnings, toBalance: money(owed - toEarnings) };
};

module.exports = { cashSettlement };
