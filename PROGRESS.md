# Audit progress

Branch `audit/e2e` (worktree `.claude/worktrees/audit`), based on master `4ba74e8`. Not pushed. No app code changed yet.

## State
- Steps 1-6 done. Waiting for the owner to choose which bugs to fix (Step 7). Nothing deployed.
- Safety check: no hidden code, all installed packages match the lock files, GitHub master matched at the start.
- `origin/bugfix` still carries malware. Never check it out.

## Baseline
- Frontend: 23/23 tests, build OK, lint 0 errors / 145 warnings.
- Backend: 138 of 143 check scripts passed in one go. 3 refused a shared database address and pass with their own.
  2 (`tipInTotalCheck`, `welfareFundPaymentCheck`) look for exact wording in `verifyPayment` that commit 4ba74e8 moved
  to `completeBookingPayment`; the checks need updating, not the app.

## Bugs (C = confirmed by running it, S = suspected from code)
| # | Severity | Problem | Where (backend/ unless noted) | Found |
|---|---|---|---|---|
| 1 | Critical | Job starts and completes with `otp: null` before any OTP exists | controllers/bookingController.js:2357, 2592 | C |
| 2 | Critical | Paid booking cancelled: no refund, still "paid"; a cancelled booking can still raise a payment | bookingController.js:1617, updateBooking; paymentController.js:144 | C |
| 3 | Critical | Approved extras paid online never reach the partner or commission | bookingController.js:2670 | C |
| 4 | Critical | Insta Work paid/confirmed twice at once settles twice | controllers/instaCustomerController.js:637 | C |
| 5 | Critical | Kit money moves in both wallet balances: refund doubled, instalment taken twice | utils/kitWallet.js:63-64 | C |
| 6 | Critical | Partner can cancel again (penalty + compensation repeat), cancel or reopen a completed job | bookingController.js:1617, 2160 | C |
| 7 | Critical | Pending and suspended partners can accept jobs; suspended ones keep full API access | bookingController.js:1598; middleware/authMiddleware.js:49 | C |
| 8 | Critical | Customer phone and address shown to every nearby partner, even unverified, before accepting | bookingController.js:1340 | C |
| 9 | High | Jobs offered to and accepted by partners of any category | bookingController.js:1340, createBooking dispatch | C |
| 10 | High | A customer can grab or lock another customer's open booking | bookingController.js:1598, 3450 | C |
| 11 | High | No limit on wrong passwords or job OTPs; login accepts database operators | authController.js:545; bookingController.js:2357 | C |
| 12 | High | Old logins survive a password change; deactivated staff can log in | authController.js:769, 545; authMiddleware.js:49 | C |
| 13 | High | Any user can read (with home address) or delete anyone's scrap listing | controllers/scrapController.js:185, 203 | C |
| 14 | High | Coins page fails for everyone | controllers/coinController.js:65 | C |
| 15 | High | Admin > Provider Subscriptions is a blank page | frontend/src/modules/admin/pages/AdminProviderSubscriptions.jsx:36 | C |
| 16 | High | Instalment job run by two servers at once charges twice | cron/kitDuesJobs.js:33 | C |
| 17 | High | Kit stock goes below zero | controllers/kitOrderController.js:559 | C |
| 18 | High | Repeated taps create duplicate bookings (checkout and lead) | createBooking; controllers/leadController.js:1754 | C |
| 19 | High | Any partner can propose a time on someone else's booking; accepting revives a cancelled one | bookingController.js:3257, 3320 | C |
| 20 | High | Rating 1000 accepted, and reviews before the job is done | bookingController.js:3198 | C |
| 21 | Medium | Single-use coupon used twice at once; not returned on cancel | bookingController.js:532 | C |
| 22 | Medium | Partner owing dues, or customer with an active job, can delete the account | authController.js deleteUserAccount | C |
| 23 | Medium | Past/nonsense dates, quantity 0.01, invented items, rescheduling completed jobs accepted | bookingController.js:289, 1271 | C |
| 24 | Medium | Server down: "No bookings found", wallet Rs 0, "Finding a Sewak" instead of an error | frontend/src/modules/user/pages (ServiceHistory.jsx:390, Wallet, LiveTracking) | C |
| 25 | Medium | One expired login logs out customer, partner and admin together | frontend/src/lib/api.js:49 | C |
| 26 | Medium | Invalid or employee referral code gives a server error | controllers/homeController.js:749 | C |
| 27 | Medium | Bazaar category Active/Inactive button does nothing | frontend/src/modules/admin/pages/AdminBazaar.jsx:781 | C |
| 28 | Medium | Insta Work commission records are never saved | models/CommissionLog.js:4 | C |
| 29 | Low | Admins are not alerted about new partner offers | controllers/offerController.js:43 | S |

## Re-running the tests
`backend/audit/01_bookings.js`, `02_rest.js`, `03_more.js`, `06_insta.js` need the server on :5098 with a scratch replica-set
database on :27119 and dummy keys in `backend/.env`. `lib.js` holds the addresses. In 02, the kit order-placing and
withdrawal-reject lines call wrong addresses and do not count; 03 covers kit confirmation.

## Not tested
Real Razorpay/SMS/WhatsApp/push/email/Cloudinary/Google/Apple, the live site, real phones, trainer panel actions,
Bazaar deals, banners, broadcasts, coupon/earnings reports and every admin form.
