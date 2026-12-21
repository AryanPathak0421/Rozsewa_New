/**
 * Found by booking end to end on the real screens:
 * - the partner's "New Request!" popup did not say when the job is;
 * - it could not scroll, so Accept / Reject went off a short phone;
 * - partners read "Booking on_the_wayed" and "Booking completeded";
 * - customers were told "Booking Confirmed!" before any partner accepted, and
 *   "Broadcasting to all" after choosing one partner;
 * - "Track Booking" opened tracking without saying which booking.
 *
 *   node scripts/bookingFlowPolishCheck.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8');
const popup = read('frontend', 'src', 'modules', 'provider', 'components', 'IncomingRequestModal.jsx');
const list = read('frontend', 'src', 'modules', 'provider', 'components', 'RecentBookingsList.jsx');
const checkout = read('frontend', 'src', 'modules', 'user', 'pages', 'Checkout.jsx');
const bookings = read('backend', 'controllers', 'bookingController.js');

let passed = 0;
let failed = 0;
const check = (l, f) => { try { f(); passed += 1; console.log(`  ok  ${l}`); } catch (e) { failed += 1; console.log(`  FAIL  ${l}`); } };

check('the request popup says when the job is, and the server sends it', () => {
    assert.ok(/requestWhen\(request\.bookingDate, request\.bookingTime\)/.test(popup));
    assert.ok(/emit\('NEW_BOOKING_REQUEST', \{[\s\S]{0,700}bookingDate: booking\.bookingDate,\s*bookingTime: booking\.bookingTime/.test(bookings));
});
check('the popup scrolls, with its answer buttons always in reach', () => {
    assert.ok(/max-h-\[calc\(100dvh-2rem\)\][^"]*overflow-y-auto/.test(popup));
    assert.strictEqual((popup.match(/data-request-actions/g) || []).length, 2);
    assert.ok((popup.match(/data-request-actions[^>]*sticky -bottom-6/g) || []).length === 2);
});
check('no toast is built by gluing "ed" to a status', () => {
    assert.ok(!/\+ 'ed'/.test(list));
    assert.ok(/title: actionToast\(action\)/.test(list));
});
check('a new booking is "placed" until a partner accepts it', () => {
    assert.ok(!/title: 'Booking Confirmed! ✓'/.test(bookings));
    assert.ok(/title: 'Booking placed'/.test(bookings));
    assert.ok(/createdBooking\?\.providerId/.test(checkout), 'the waiting screen knows a chosen partner from an open request');
});
check('every way from checkout to tracking names the booking', () => {
    assert.ok(!/navigate\("\/tracking"/.test(checkout));
    assert.strictEqual((checkout.match(/navigate\(`\/tracking\?bookingId=\$\{bookingId\}`/g) || []).length, 4);
});
console.log(failed ? `\n${failed} failing` : `\n${passed} booking flow checks passed.`);
process.exit(failed ? 1 : 0);
