const express = require('express');
const router = express.Router();
const { 
    createBooking, getUserBookings, getProviderBookings, updateBooking, 
    updateBookingStatusByProvider, verifyStartOTP, verifyEndOTP, 
    getProviderReviews,
    getProviderBookingStats,
    getProviderReviewStats,
    submitReview, replyReview,
    proposeSchedule, acceptSchedule, rejectSchedule, checkOverlapStatus,
    counterOfferBooking, acceptCounterOffer, rejectCounterOffer, collectPayment,
    requestWorkshop, verifyWorkshopPickup, requestWorkshopReturn, verifyWorkshopReturn, cancelWorkshop,
    remindExtraCharges
} = require('../controllers/bookingController');
const { protect, partnerOnly, verifiedPartner } = require('../middleware/authMiddleware');
const { hideBookingOtpsFromProviders } = require('../utils/hideBookingOtps');

// A partner's responses never carry the customer's OTPs.
router.use(hideBookingOtpsFromProviders);

// The same booking sent twice (a double tap, a retry) is one booking.
const once = require('../middleware/once');
router.post('/', protect, once(({ user, body: b = {} }) => [user._id, b.providerId, b.serviceId, b.items, b.bookingDate, b.bookingTime, b.address]), createBooking);
router.get('/', protect, getUserBookings);
router.get('/provider', protect, getProviderBookings);
router.get('/provider/stats', protect, getProviderBookingStats);
router.get('/provider/overlap-check', protect, checkOverlapStatus);
router.put('/:id', protect, updateBooking);
router.patch('/:id/status', protect, updateBookingStatusByProvider);
router.post('/:id/start', protect, verifyStartOTP);
router.post('/:id/complete', protect, verifyEndOTP);
// Extra charges still waiting on the customer: send them a reminder.
router.post('/:id/extra-charges/remind', protect, remindExtraCharges);
// Workshop Required: item to the partner's shop and back, each against a customer OTP.
router.post('/:id/workshop/request', protect, requestWorkshop);
router.post('/:id/workshop/pickup', protect, verifyWorkshopPickup);
router.post('/:id/workshop/return-request', protect, requestWorkshopReturn);
router.post('/:id/workshop/return', protect, verifyWorkshopReturn);
router.post('/:id/workshop/cancel', protect, cancelWorkshop);
router.post('/:id/review', protect, submitReview);
router.get('/provider/reviews', protect, getProviderReviews);
// The rating itself, over every review rather than the page above.
router.get('/provider/reviews/stats', protect, getProviderReviewStats);
router.post('/:id/reply', protect, replyReview);

router.patch('/:id/propose-schedule', protect, partnerOnly, verifiedPartner, proposeSchedule);
router.patch('/:id/accept-schedule', protect, acceptSchedule);
router.patch('/:id/reject-schedule', protect, rejectSchedule);

// Legacy "negotiation" counter-offer endpoints removed: nothing ever populated
// booking.negotiation, so the UI uses the real flow instead (provider counters
// via PATCH /:id/status with offerDecision, customer resolves via PUT /:id with
// counterDecision). Left exposed, /counter-offer let any verified partner pin an
// open booking to themselves (locking it out of dispatch, no expiry) and
// /accept-counter set totalAmount to a raw amount with no GST/fee/travel. The
// controller functions stay for the unit check that calls them directly.

// Dedicated payment collection endpoint (enforces all business rules)
router.patch('/:id/collect-payment', protect, collectPayment);

module.exports = router;
