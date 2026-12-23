const crypto = require('crypto');
const KycCheck = require('../models/KycCheck');

const FIELDS = { pan: 'kycPanNumber', aadhaar: 'kycAadhaar', gst: 'gst', license: 'kycLicence' };

const keyFor = (kind, number) => crypto
    .createHmac('sha256', String(process.env.JWT_SECRET || ''))
    .update(`${kind}:${String(number).trim().toUpperCase()}`)
    .digest('hex');

/** The verification service confirmed this number. */
const recordKycCheck = async (kind, number) => {
    try {
        const key = keyFor(kind, number);
        await KycCheck.updateOne({ key }, { $set: { kind, checkedAt: new Date() } }, { upsert: true });
    } catch (err) {
        // The person is still verified; the admin is only asked to look again.
        console.error('[kycChecks] could not record a check:', err.message);
    }
};

/** Adds `kycChecks: { pan, aadhaar, gst }` (true = really checked, false = not) to providers sent to an admin. */
const withKycChecks = async (input) => {
    const list = (Array.isArray(input) ? input : [input]).map(p => (typeof p?.toJSON === 'function' ? p.toJSON() : p));
    const keys = list.flatMap(p => Object.entries(FIELDS).filter(([, f]) => p[f]).map(([kind, f]) => keyFor(kind, p[f])));
    let found = new Set();
    try {
        if (keys.length) found = new Set((await KycCheck.find({ key: { $in: keys } }).select('key').lean()).map(c => c.key));
    } catch (err) {
        console.error('[kycChecks] could not read the checks:', err.message);
    }
    for (const p of list) {
        p.kycChecks = {};
        for (const [kind, f] of Object.entries(FIELDS)) if (p[f]) p.kycChecks[kind] = found.has(keyFor(kind, p[f]));
    }
    return Array.isArray(input) ? list : list[0];
};

module.exports = { recordKycCheck, withKycChecks };
