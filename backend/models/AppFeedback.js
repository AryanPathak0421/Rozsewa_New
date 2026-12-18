const mongoose = require('mongoose');

// General feedback about RozSewa, sent from the customer home page. Booking
// reviews live on the booking itself; this is everything else. The sender's
// name and number are copied in at the time so the admin always sees who it
// was, whichever kind of account sent it.
const APP_FEEDBACK_TOPICS = ['app', 'service', 'pricing', 'suggestion', 'other'];
const APP_FEEDBACK_STATUSES = ['new', 'read', 'resolved'];

const appFeedbackSchema = mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    userRole: { type: String, default: 'customer' },
    name: { type: String, default: '' },
    mobile: { type: String, default: '' },
    rating: { type: Number, min: 1, max: 5, required: true },
    topic: { type: String, enum: APP_FEEDBACK_TOPICS, default: 'app' },
    message: { type: String, required: true, minlength: 5, maxlength: 1000 },
    status: { type: String, enum: APP_FEEDBACK_STATUSES, default: 'new', index: true },
}, { timestamps: true });

appFeedbackSchema.index({ userId: 1, createdAt: -1 });

const AppFeedback = mongoose.model('AppFeedback', appFeedbackSchema);
module.exports = AppFeedback;
module.exports.APP_FEEDBACK_TOPICS = APP_FEEDBACK_TOPICS;
module.exports.APP_FEEDBACK_STATUSES = APP_FEEDBACK_STATUSES;
