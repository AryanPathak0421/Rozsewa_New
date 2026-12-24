const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
    mobile: {
        type: String,
        required: false
    },
    email: {
        type: String,
        required: false
    },
    otp: {
        type: String,
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now,
        index: { expires: '5m' } // OTP expires in 5 minutes
    },
    // When this code first went out; asking again within 10 minutes resends it.
    firstSentAt: { type: Date }
});

const OTP = mongoose.model('OTP', otpSchema);

module.exports = OTP;
