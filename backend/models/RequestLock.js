const mongoose = require('mongoose');

/** A request being carried out right now, so the same one sent again is recognised (middleware/once). */
const requestLockSchema = new mongoose.Schema({
    _id: { type: String },
    bookingId: { type: mongoose.Schema.Types.ObjectId, default: null },
    notifiedCount: { type: Number },
    expiresAt: { type: Date, required: true }
});
requestLockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RequestLock', requestLockSchema);
