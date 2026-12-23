const mongoose = require('mongoose');

// One row for each PAN, Aadhaar, GST or driving licence number the verification service really
// confirmed. Written by the server only, so an admin can tell a checked number
// from one nobody has checked. `key` is a keyed hash: the number is not here.
const kycCheckSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    kind: { type: String, enum: ['pan', 'aadhaar', 'gst', 'license'], required: true },
    checkedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('KycCheck', kycCheckSchema);
