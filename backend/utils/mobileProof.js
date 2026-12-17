const VerifiedMobile = require('../models/VerifiedMobile');

const KEEP_MS = 24 * 60 * 60 * 1000;

/** The right OTP was entered for this number. */
const remember = (mobile) => VerifiedMobile.updateOne(
    { _id: String(mobile) },
    { $set: { expiresAt: new Date(Date.now() + KEEP_MS) } },
    { upsert: true }
);

const isProved = async (mobile) => !!(await VerifiedMobile.exists({ _id: String(mobile), expiresAt: { $gt: new Date() } }));

/** One proof makes one account or one change of number. */
const use = (mobile) => VerifiedMobile.deleteOne({ _id: String(mobile) });

// The app answers this code by asking for the OTP and sending the request again.
const NOT_PROVED = { code: 'MOBILE_NOT_VERIFIED', message: 'Please verify this mobile number with the OTP first.' };

const passwordProblem = (password) => (typeof password === 'string' && password.length >= 6
    ? null
    : 'Password must be at least 6 characters.');

module.exports = { remember, isProved, use, NOT_PROVED, passwordProblem };
