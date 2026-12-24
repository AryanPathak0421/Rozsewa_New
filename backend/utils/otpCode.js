const OTP = require('../models/OTP');
const { generateOtp } = require('./otpGuard');

const WORKS_MS = 5 * 60 * 1000; // as long as models/OTP keeps it
const REUSE_MS = 10 * 60 * 1000;

/**
 * The code to send to `who` ({ mobile } or { email }), good for 5 minutes from
 * now. Asked for again while the last one still works, it is the same code: a
 * late SMS from the first try used to arrive already dead. After 10 minutes a
 * new one is made, so no code lives on just by being asked for.
 */
const otpFor = async (who) => {
    const now = new Date();
    const last = await OTP.findOne(who).lean();
    const firstSentAt = last?.firstSentAt || last?.createdAt;
    const reuse = last && now - last.createdAt < WORKS_MS && now - firstSentAt < REUSE_MS;
    const otp = reuse ? last.otp : generateOtp();
    await OTP.updateOne(who, { $set: { otp, createdAt: now, firstSentAt: reuse ? firstSentAt : now } }, { upsert: true });
    return otp;
};

module.exports = { otpFor };
