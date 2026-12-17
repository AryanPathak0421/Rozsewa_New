const mongoose = require('mongoose');

/**
 * A mobile number whose OTP was entered correctly, remembered long enough to
 * finish a registration (a partner's has nine steps and a payment).
 */
const verifiedMobileSchema = new mongoose.Schema({
    _id: String,
    expiresAt: { type: Date, required: true }
}, { versionKey: false });

verifiedMobileSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('VerifiedMobile', verifiedMobileSchema);
