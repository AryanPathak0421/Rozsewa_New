# Audit progress

Branch `audit/e2e` (worktree `.claude/worktrees/audit`), based on master `4ba74e8`. Not pushed. No app code changed yet.

## State
- Steps 1-7 done: every real bug (#1-#29) is fixed, one commit per fix on `audit/e2e`. Nothing pushed or deployed.
- #17 was withdrawn: `models/StarterKitItem.js` says stock goes below zero on purpose (backorders).
- Also fixed, same mistakes elsewhere: Insta Work contact details shown before accepting (as #8); tips and
  cancellation penalties overwriting other wallet changes (as #4).
- All checks pass: 144 backend scripts (including `scripts/auditFixesCheck.js`), 23 frontend tests, build, 53 screens swept after the last fixes.
- Next: Step 8 (deploy), only when the owner says "deploy".
- `origin/bugfix` still carries malware. Never check it out.

## Before deploying
- Cancelling a paid booking now sends a REAL Razorpay refund by itself. Try one in Razorpay test mode first.
- Old records are not corrected: past unrefunded cancellations, unpaid extras, doubled kit refunds/instalments and
  double-settled Insta Work jobs need a review on the live data.
- Open bookings made before the deploy have no category, so they are still offered to every category until taken.
- Bookings with an expired or used-up coupon are now refused with a message instead of going through at full price.
- Staff whose HRM record is inactive or not yet verified can no longer log in.

## Baseline
- Frontend: 23/23 tests, build OK, lint 0 errors / 145 warnings.
- Backend: 138 of 143 check scripts passed in one go. 3 refused a shared database address and pass with their own.
  2 (`tipInTotalCheck`, `welfareFundPaymentCheck`) look for exact wording in `verifyPayment` that commit 4ba74e8 moved
  to `completeBookingPayment`; the checks need updating, not the app.

## Bugs: all fixed (line numbers are from before the fixes; C = confirmed by running it, S = suspected from code)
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
| 17 | - | NOT A BUG: kit stock goes below zero on purpose (backorders) | controllers/kitOrderController.js:559 | - |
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
| 29 | Low | Admins are not alerted about new partner offers | controllers/offerController.js:43 | C |

## Re-running the tests
`TEST_DB_URI="mongodb://127.0.0.1:27119/fixes?replicaSet=rs0" node backend/scripts/auditFixesCheck.js [number ...]` is the
regression suite for the fixes (scratch local replica set, real API, nothing sent out).

`backend/audit/01_bookings.js`, `02_rest.js`, `03_more.js`, `06_insta.js` need the server on :5098 with a scratch replica-set
database on :27119 and dummy keys in `backend/.env`. `lib.js` holds the addresses. In 02, the kit order-placing and
withdrawal-reject lines call wrong addresses and do not count; 03 covers kit confirmation.

## Not tested
Real Razorpay/SMS/WhatsApp/push/email/Cloudinary/Google/Apple, the live site, real phones, trainer panel actions,
Bazaar deals, banners, broadcasts, coupon/earnings reports and every admin form.

## Browser run, 17 Dec 2026 (B1 to B28, all fixed)
Full flows driven in the local browser as customer, partner and admin. New findings, all reproduced on screen:

| # | Severity | Problem | Where |
|---|---|---|---|
| B1 | High | No GPS: a lead is silently saved at Delhi, so no local partner gets it | frontend/src/modules/user/pages/LeadRequirementForm.jsx:1012 |
| B2 | High | Re-Book opens "Demo Service", which the server refuses | ServiceHistory.jsx (Re-Book button) |
| B3 | High | Partner's request popup stays after the customer cancels, after reload, and for the next partner who logs in | SocketContext.jsx (sessionStorage activeRequest) |
| B4 | High | Insta Work: partner list never loads when a service has only one worker type | InstaWork.jsx pickService / chooseSupply |
| B5 | High | Lead form promises contact is masked until the customer accepts; any partner paying the fee sees it all | LeadRequirementForm.jsx, unlockLead |
| B6 | High | After a counter-offer the partner card says 420 is billed to the customer; the bill is 498 | RecentBookingsList.jsx |
| B7 | High | Partner is not told when a confirmed booking is rescheduled | bookingController.js updateBooking |
| B8 | High | Insta Work notification shows the full address before acceptance (missed in fix #8) | instaCustomerController.js createJob, selectPartner |
| B9 | Medium | Service notes typed at checkout are never saved | Checkout.jsx:89 |
| B10 | Medium | Partner's own chat messages look like the customer's | components/ChatModal.jsx:39 |
| B11 | Medium | Home shows "From 199" for every partner | Index.jsx:161 |
| B12 | Medium | Booking details and invoice: provider blank, taxes always 0 | ServiceHistory.jsx:210, 254, 576, 657 |
| B13 | Medium | Suspended partner cannot open Bookings to finish a running job; screen says "verification in progress" | ProtectedRoute.jsx |
| B14 | Medium | Partner's Insta screen stays on "awaiting confirmation" after payment (server sends INSTA_JOB_CLOSED, screen listens for INSTA_JOB_PAID) | ProviderInstaWork.jsx |
| B15 | Medium | One offer shown as 350, 390 and 463 (travel is added to customerOffer) | DistanceChargeService.js |
| B16 | Medium | Leads page shows balance 0 when the wallet holds recharge money | ProviderLeads.jsx:524 |
| B17 | Medium | Header account button is cut off on a 375px phone | TopNav.jsx |
| B18 | Medium | Admin dashboard Active Bookings counts a status that does not exist | adminController.js:431, 486 |
| B19 | Low | Reminder always says "In 20 minutes" | BookingReminderModal.jsx:90 |
| B20 | Low | Partner popup: base minus discount does not equal the total | IncomingRequestModal.jsx |
| B21 | Low | Own cancellation shown as "cancelled by the provider or has expired" | Checkout.jsx |
| B22 | Low | Raw code error shown when the payment gateway cannot be reached | paymentController.js createOrder |
| B23 | Low | Review without stars only says "Failed to submit review" | PostService.jsx |
| B24 | Low | Double tap on an Insta booking books it and also shows an error | InstaWork.jsx book |
| B25 | Low | Cash jobs list "Travel Charge +40" in the statement, though no money moved | bookingController.js verifyEndOTP |
| B26 | Low | Customer sees the partner's unlock fee as the request's "Price" | MyLeads.jsx |
| B27 | Low | Unpaid online booking is labelled PREPAID in admin | AdminBookings.jsx |
| B28 | Low | Checkout is blank if the Google Maps key is missing from the build | Checkout.jsx:75 vs LocationGate.jsx:40 |

Not covered: typing passwords/login OTPs, real online payment, real maps, uploads (stand-in used), Sewak, trainer, kit store, Bazaar deals.

### Fixes for B1 to B28
One commit per fix on `audit/e2e`. Server fixes have a test in `backend/scripts/auditFixesCheck.js` (B3, B7, B8, B9, B11, B15, B18, B20, B22, B25) that failed first; B1 and B2 have tests in `frontend/src/test`.
Seen working again in the local browser: B1 to B4, B5 (short label), B9 to B14, B17, B18, B20, B21, B24, and the B6 caption on an open offer.
Not seen on screen again (code and build only, or server test): the B5 paragraph, B6 after a counter, B7, B8, B15, B16, B19, B22, B23, B25 to B28.

Also fixed: counters and fixed-price answers dropped the travel charge or coins from the bill; Insta Work said "no partners" before the place was confirmed; any counter decision closed every partner's request popup.

**B29 (money), fixed on the owner's decision.** An open request (no partner chosen) left the travel charge out of the booked total, though checkout showed it in Total Payable. It is now billed from the start and replaced by the partner's real distance on accepting. An open shop visit was charged travel on accepting; it no longer is. Requests already open when this is deployed keep the total they were booked at, adjusted only by the difference from the estimate. Test B29.

## Second full run, 17 Dec 2026 (C1 to C21, all fixed)
Every page opened as guest, customer, partner, Sewak, trainer and admin (no crash or blank page), plus Sewak, training, support, scrap, staff, coupon, complaint and profile rules.

| # | Severity | Problem | Where |
|---|---|---|---|
| C1 | High | Supervisor is logged out seconds after signing in: the live-alerts code asks for admin-only lists, gets 401, and 401 ends the session | SocketContext.jsx (isAdmin includes supervisor), authMiddleware.js:97 |
| C2 | High | Employee cannot open the admin panel at all | AdminLayout.jsx:16 |
| C3 | High | Completing training puts a suspended Sewak back live | trainingPanelController.js completeTraining |
| C4 | High | A suspended account can send KYC again and move itself to pending (kycStatus draft or rejected) | providerController.js submitKYC |
| C5 | High | A partner can accept a Sewak-only request by its id (it is not listed to them) | bookingController.js updateBookingStatusByProvider |
| C6 | High | A Sewak without the required Skill Session is offered the job and can accept it | bookingController.js eligiblePendingFor, accept |
| C7 | High | Registering without a password sets 123456 (partner and Sewak) | providerController.js registerSewak, registerProvider |
| C8 | High | Server creates accounts, and changes a mobile number, without checking the OTP | authController.js registerUser, updateUserProfile; providerController.js |
| C9 | High | Customer wallet money (recharge, 50 compensation) cannot pay for a booking or be withdrawn; only Bazaar unlock uses it | Checkout.jsx, Wallet.jsx:268 |
| C10 | Medium | Wrong super-admin PIN logs the admin out | adminController.js:2709 |
| C11 | Medium | An admin with no permissions saved sees all 54 menu links, every one returns to the dashboard | AdminLayout.jsx:26, AdminSidebar.jsx:86 |
| C12 | Medium | Trainer is logged out when the same browser also has a customer, partner or admin login | AuthContext.jsx checkAuthStatus |
| C13 | Medium | A verified partner can switch trade through the profile request and stay verified (not on screen) | providerController.js updateProviderProfile |
| C14 | Medium | Skill Session: past dates accepted, a triple tap makes three sessions, attendance can be marked before the day | skillSessionController.js |
| C15 | Medium | Coupons accept "abc", "-50", "500%", a past expiry and zero uses | adminController.js createCoupon |
| C16 | Medium | Sell Scrap page never shows what was posted: posting goes to Bazaar, the page reads the old scrap list | pages/Scrap/index.jsx:35, AddScrap.jsx:274 |
| C17 | Medium | Support tickets can be sent without login with no limit, and are filed under any partner whose number is typed | supportController.js createPublicTicket |
| C18 | Medium | Nobody is told about a new complaint | complaintController.js createComplaint |
| C19 | Low | Duplicate email on profile, empty ticket, staff or address give a raw database error; address accepts coordinates 999,999 | authController.js, supportController.js, staffController.js |
| C20 | Low | New complaint shows "Booking: N/A" until reloaded | complaintController.js createComplaint |
| C21 | Low | /booking-waiting is an unused demo screen with an invented partner ("Ramesh Services") | BookingWaiting.jsx |

Suspected, not proven: Skill Session reminders use the server's clock zone, so they are 5.5 hours off if the server runs on UTC (cron/skillSessionJobs.js).
Checks: `backend/audit/08_roles.js` to `12_more.js`.

### Fixes for C1 to C21
One commit per fix on `audit/e2e`. Tests C1 to C22 in `backend/scripts/auditFixesCheck.js` failed first. C10 (PIN) is in test C1, C8 in C7.
Also found and fixed: C22, every visitor counted as one behind nginx, so registration KYC checks were limited to 12 an hour for the whole platform; C23, the profile always showed 0 bookings; Skill Session reminders now use India time.
C9 decision taken: wallet money can be used at checkout (not travel, which is left to pay). It comes back if the booking is cancelled, and the partner is still paid in full.
Seen in the local browser: C1, C2, C8 (change of number and customer sign-up), C9, C10, C11, C12, C16, C21, C23, and 64 pages with no crash. The rest by server tests only.

Deploy order: server first. Rules that change for people: a Sewak without the Skill Session a service needs stops getting jobs for it; partners and Sewaks in the middle of registering are asked for the OTP once more.

## Round 4, 17 Dec 2026 (R1 to R7, all fixed)
A fresh code audit of master `07115dd` (six areas, read in full). Everything the earlier rounds fixed was left alone; these are bugs still present. Branch `audit/round4-fixes`, one commit per fix, nothing pushed or deployed. Each bug has a test that failed first (R1 to R7 in `backend/scripts/auditFixesCheck.js`, except R5 which also has `frontend/src/test/leadPayload.test.js`).

| # | Severity | Problem | Where | Fix commit |
|---|---|---|---|---|
| R1 | Critical | updateEmployee/deleteEmployee had no per-record scope: any supervisor could edit or delete any employee (reset password, set own allowedCreationScope to 'all', self-verify, delete rivals) | controllers/adminController.js updateEmployee/deleteEmployee; routes/adminRoutes.js:144-145 (supervisor) | `a5b443c` |
| R2 | High | Rejecting a withdrawal credited availableBalance back, then if the ledger-row write threw the catch reset the request to pending without reversing the refund — rejecting again double-credited | controllers/withdrawalController.js updateWithdrawalStatus | `0a9fdcc` |
| R3 | High | adminBookingScope scoped only 'supervisor'; an 'employee' saw every booking on the platform (customer name/mobile/email) plus platform revenue | controllers/adminController.js adminBookingScope; routes/adminRoutes.js:236,239 (employee) | `ddaf03e` + `9c26f07` |
| R4 | High | Orphaned legacy /counter-offer, /accept-counter, /reject-counter let any verified partner pin an open booking to themselves (no claim, no expiry) and set totalAmount to a raw amount with no GST/fee/travel | controllers/bookingController.js; routes/bookingRoutes.js:50-52 | `7b4a479` |
| R5 | High | Lead form collected/validated contactName/phone/email but buildPayload never sent them and createLead never read them — the entered number was dropped, partners called the account number | frontend LeadRequirementForm.jsx / lib/leadPayload.js; controllers/leadController.js; models/Lead.js | `007d9a3` |
| R6 | High | A re-assigned Sewak's notification carried the raw full address before acceptance, while createJob/selectPartner mask it with areaOf | controllers/instaProviderController.js rejectJob | `3d3632a` |
| R7 | High | createPublicTicket returned the whole ticket (incl. the admin-only note naming the partner behind the number) to the anonymous submitter — number enumeration + partner PII | controllers/supportController.js createPublicTicket | `8c158f1` |

### Fixes and decisions
- R3: both supervisor AND employee are now scoped to their team's sewaks (via `teamCodesFor`/`teamSewakIds`), matching `getAdminStats`. `9c26f07` only rewords the condition so `bookingFilterCheck.js`'s source anchor still matches; no behaviour change.
- R4: the three legacy routes are removed; the controller functions stay (homeVisitOffPartnerSideCheck imports `counterOfferBooking` directly). The UI uses the real flow (provider: PATCH /:id/status offerDecision; customer: PUT /:id counterDecision).
- R5: new `contact { name, phone, email }` on the Lead (default empty, no migration). Stored on create; shown to a partner only AFTER unlock, over the account contact the UI reads — never before unlock.
- R6: `areaOf` now imported at module scope in instaProviderController.
- R7: the partner-identity note is still stored for admins; the anonymous caller now gets only `{ success, ticketId, message }`.

### Verified
- Full `auditFixesCheck.js` suite (R1 to R7 + all earlier B/C) passes on a local scratch replica set.
- All 144 `backend/scripts/*Check.js` pass (COIN ones with COIN_TEST_URI).
- Frontend: 31/31 vitest, `vite build` OK.

### People-facing / deploy notes
- R3 changes what office staff see: an employee now sees only their own team's bookings, not the whole platform.
- R4 removes three endpoints the UI never called; no screen is affected.
- R5 and parts of the lead flow are frontend (Vercel on push) + backend (server deploy); the rest of R1 to R7 are backend-only.

### Round-4 Medium/Low fixes (R8 to R21, all fixed)
A second pass fixed the remaining Medium/Low findings. Same branch `audit/round4-fixes`, one commit per fix, failing test first (R8 to R21 in `auditFixesCheck.js`, with `digits.test.js` on the frontend). Full suite, all 144 `*Check.js` and 33 frontend tests pass.

| # | Severity | Fix | Where | Commit |
|---|---|---|---|---|
| R8 | Medium | Lead free-service allowance reads the admin setting (`PartnerProgram.freeServiceCount`), not a hardcoded 3 | leadController.js `freeLeftOf`/`freeServiceBase` | `7d41a0e` |
| R9 | Medium | A cash (`paymentMode:'after'`) booking's bill cannot be paid online (only a tip can) | paymentController.js createOrder | `35fb249` |
| R10 | Medium | Bazaar unlock claims the unique record before debiting, so concurrent taps cannot double-charge | bazaarController.js unlockLead | `ee37be6` |
| R11 | Medium | Admin coin debit decrements the balance (atomic guard) before draining lots | adminCoinController.js adjustWallet | `473dec5` |
| R12 | Medium | Lead form answers (dynamicAnswers/preview) are hidden until the partner unlocks | leadController.js getNearbyLeads/getLeadDetails | `7aa1dc2` |
| R13 | Medium | Global search and admin notifications are admin-only, not for all staff | adminRoutes.js /search, /notifications | `e245f17` |
| R14 | Medium | Admin-created staff get a strong random password, not `123456` | adminController.js addEmployee | `4bd0102` |
| R15 | Low | Complaint status update validates the value and returns a clean 400 | complaintController.js updateComplaintStatus | `a04fd87` |
| R16 | Low | A review is one-time; replying to a partnerless booking returns 403 not 500 | bookingController.js submitReview/replyReview | `36aaa5d` |
| R17 | Low | noOperators refuses bodies nested deeper than it can vet (was waved through past depth 12) | middleware/noOperators.js | `22c2ce2` |
| R19 | Low | walletController.addMoney credits atomically via addToWallet | walletController.js | `ae78e1c` |
| R20 | Low | A coupon expiring today can still be toggled today (toggle uses creation's grace, blocks only enabling) | adminController.js toggleCouponStatus | `b4f5d2c` |
| R21 | Low | Releasing a never-committed coin hold no longer inflates totalRefunded | services/CoinService.js release | `2c03d14` |
| L14 | Low | Razorpay prefill strips all non-digits (onlyDigits helper), not just the letter 'D' | frontend InstaWork.jsx / lib/digits.js | `c8d7134` |
| L15 | Low | Checkout address list key and highlight compare `_id`, not `id` | frontend Checkout.jsx | `0d4f5f2` |

Also: `9c26f07`, `4a5d4a9` only reword two source-level `*Check.js` to match legitimately-changed code (adminBookingScope condition, freeLeftOf signature) — no behaviour change.

### Still deferred / not done
- **M2 — SSO links onto a local account by an unverified email (pre-registration hijack)** (authController.js googleSignIn/appleAuth, registerUser, updateUserProfile). NOT fixed: both SSO link-points already guard on the provider's `email_verified`, so the residual risk is a local account created with an email its owner never proved. Closing it safely needs email verification at registration/profile (a coordinated frontend email-OTP step, mirroring mobileProof) — enforcing it server-side alone would break the current onboarding, which has no email-OTP step. Needs a product decision + frontend change.
- Legacy `acceptCounterOffer` race guard — moot: R4 removed its route, so it is unreachable.
- Skill Session timezone is approximate at day edges (cron/skillSessionJobs.js) — carried over, not addressed.
