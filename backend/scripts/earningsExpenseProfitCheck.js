/**
 * Earning note (item 41): city-wise report already existed on the Earnings
 * screen, but there was no "Total Expense" or "Total Profit" figure — the
 * screen only ever went as far as Net Revenue (Company Revenue minus coin
 * discounts). The user confirmed Total Expense means Partner Payouts (the
 * platform's one real cash outflow). Net Revenue is already what is left after
 * that, so Total Profit is Net Revenue, not Net Revenue less the payout again.
 *
 *   node scripts/earningsExpenseProfitCheck.js
 */
const assert = require('assert');
const path = require('path');
const fs = require('fs');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel.split('/').join(path.sep)), 'utf8');
const feRead = (rel) => fs.readFileSync(
    path.join(__dirname, '..', '..', 'frontend', 'src', rel.split('/').join(path.sep)), 'utf8');

let passed = 0;
const check = (label, fn) => { fn(); passed += 1; console.log(`  ok  ${label}`); };

const sliceFn = (src, startMarker) => {
    const start = src.indexOf(startMarker);
    if (start === -1) return '';
    const next = src.indexOf('\n    static ', start + startMarker.length);
    return next === -1 ? src.slice(start) : src.slice(start, next);
};

const service = read('services/EarningsAnalyticsService.js');
const controller = read('controllers/commissionController.js');
const kpiCards = feRead('modules/admin/components/earnings/KpiCards.jsx');

console.log('\noverviewFromRollup carries Total Expense and a genuinely-computed Total Profit');

check('totalExpense is the same underlying figure as partnerPayout, per the confirmed definition', () => {
    const fn = sliceFn(service, 'static overviewFromRollup');
    assert.ok(/totalExpense: card\('payout', curr\.totals\.payout, prev\.totals\.payout\)/.test(fn));
});

check('totalProfit is Net Revenue: the payout is not taken off a second time', () => {
    const S = require('../services/EarningsAnalyticsService');
    const now = new Date(), start = new Date(now - 864e5);
    const o = S.getOverviewStats([{ totalAmount: 677, adminCommission: 41, providerPayout: 636, status: 'completed', createdAt: now }],
        [], [], [], start, now, start, start, 'day');
    assert.strictEqual(o.totalProfit.value, 41);
    assert.strictEqual(o.grossSales.value - o.totalExpense.value, o.totalProfit.value);
    assert.strictEqual(o.totalProfit.sparkline.reduce((a, v) => a + v, 0), 41, 'drawn per bin');
});

console.log('\nThe no-historical-data branch stays in sync with the two new keys');

check('an admin with zero bookings still gets zeroed totalExpense/totalProfit cards, not undefined ones', () => {
    const fn = sliceFn(controller, 'if (!hasHistoricalData)');
    assert.ok(/totalExpense: \{ value: 0, prevValue: 0, percentageChange: 0, sparkline: \[\] \}/.test(fn));
    assert.ok(/totalProfit: \{ value: 0, prevValue: 0, percentageChange: 0, sparkline: \[\] \}/.test(fn));
});

console.log('\nThe Earnings screen actually renders both new cards');

check('Total Expense and Total Profit cards are registered in the KPI grid', () => {
    assert.ok(/key: "totalExpense"/.test(kpiCards) && /label: "Total Expense"/.test(kpiCards));
    assert.ok(/key: "totalProfit"/.test(kpiCards) && /label: "Total Profit"/.test(kpiCards));
});

console.log(`\n${passed} earnings-expense-profit checks passed.\n`);
