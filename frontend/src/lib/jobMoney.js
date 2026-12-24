/**
 * What a job is worth to the partner, and who has paid it.
 *
 * A bill is lowered by what the customer paid from their wallet and by what
 * RozSewa funds (coins, offers), but the partner is still paid on all of it.
 * Takes a booking, or a new request, where the bill is called `amount`.
 */
const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const jobMoney = (job) => {
  const left = Math.max(0, money(job?.totalAmount ?? job?.amount));
  const fromWallet = money(job?.walletPaid);
  const byRozSewa = money((Number(job?.coinDiscount) || 0) + (Number(job?.offerSubsidy) || 0));
  const prepaid = money(fromWallet + byRozSewa);
  return { left, fromWallet, byRozSewa, prepaid, value: money(left + prepaid) };
};

export const rupees = (n) => `₹${money(n).toLocaleString("en-IN")}`;
