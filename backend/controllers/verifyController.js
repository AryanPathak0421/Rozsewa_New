const axios = require('axios');
const { recordKycCheck } = require('../services/kycChecks');

// Credentials must come from .env — no fallback secrets baked into source.
const BASE_URL = process.env.VERIFY_API_BASE_URL || process.env.CGPEY_BASE_URL || 'https://api.thirdparty.com';
const MERCHANT_ID = process.env.VERIFY_MERCHANT_ID || process.env.CGPEY_MERCHANT_ID;
const API_KEY = process.env.VERIFY_API_KEY || process.env.CGPEY_API_KEY;
const SECRET_KEY = process.env.VERIFY_SECRET_KEY || process.env.CGPEY_SECRET_KEY;

const getHeaders = () => ({
    'Content-Type': 'application/json',
    'x-merchant-id': MERCHANT_ID,
    'x-api-key': API_KEY,
    'x-secret-key': SECRET_KEY
});

// "Verified" is only ever the service's own answer. When the service cannot
// answer (down, our server blocked, lookup missing) nothing is verified: the
// reply says an admin will check the document by hand, and the person goes on.
const DOWN = /unavailable|not available|down\b|time(d)? ?out|not allowed|forbidden|unauthori[sz]ed|internal/i;
const serviceIsDown = (status, message) => !status || status >= 500 || [401, 403, 404].includes(status) || DOWN.test(message || '');

const MANUAL_REVIEW = {
    success: false,
    status: 'MANUAL_REVIEW',
    manualReview: true,
    message: 'We could not check this online right now. RozSewa will check it by hand.'
};

/** Ask the service, and answer the app with what it really said. `label` never includes the number. */
const askService = async (res, { path, body, label, failed, kind, number }) => {
    let status = 200;
    let data;
    try {
        ({ data } = await axios.post(`${BASE_URL}/api/v1/verify/${path}`, body, { headers: getHeaders(), timeout: 20000 }));
    } catch (error) {
        status = error.response?.status || 0;
        data = error.response?.data;
        if (!status) console.error(`[KYC] ${label}: no answer (${error.code || error.message})`);
    }
    const ok = status === 200 && !!data && data.success !== false && (data.success === true || ['VERIFIED', 'VALID', 'SUCCESS', 'OTP_SENT'].includes(data.status));
    if (ok) {
        if (kind) await recordKycCheck(kind, number);
        return res.json(data);
    }
    const message = typeof data?.message === 'string' ? data.message : '';
    // The reply repeats the number it was asked about, so only this is logged.
    console.error(`[KYC] ${label} not verified: status=${status} message="${message.replace(/[A-Z]{5}\d{4}[A-Z]|\d{6,}/gi, '***')}"`);
    if (serviceIsDown(status, message)) return res.json(MANUAL_REVIEW);
    return res.status(status === 429 ? 429 : 400).json({ success: false, message: message || failed });
};

// @desc    Verify Bank Account via Penny Drop (Fallback to IFSC since Penny Drop is not enabled)
// @route   POST /api/v1/verify/bank
// @access  Private
const verifyBank = async (req, res) => {
    const { accountNumber, ifscCode, beneficiaryName } = req.body;

    if (!ifscCode) {
        return res.status(400).json({ success: false, message: 'IFSC code is required' });
    }

    if (!accountNumber) {
        return res.status(400).json({ success: false, message: 'Account number is required' });
    }

    try {
        const Provider = require('../models/Provider');
        const exists = await Provider.findOne({ 'bankDetails.accountNumber': accountNumber });
        if (exists) {
            return res.status(400).json({ success: false, message: 'This Bank Account is already registered with another provider.' });
        }

        // CGPEY IFSC API is currently broken on their end ("providerName is not defined").
        // We use Razorpay's free public API instead for reliable IFSC verification.
        const response = await axios.get(`https://ifsc.razorpay.com/${ifscCode}`);

        res.json({
            success: true,
            status: "VERIFIED",
            data: response.data,
            message: "IFSC verified successfully"
        });
    } catch (error) {
        console.error('IFSC Verification Error:', error.response?.data || error.message);
        res.status(400).json({ 
            success: false, 
            message: 'Invalid IFSC Code or verification failed',
            error: error.response?.data || error.message
        });
    }
};

// @desc    Verify PAN
// @route   POST /api/v1/verify/pan
// @access  Private
const verifyPAN = async (req, res) => {
    const { pan } = req.body;

    if (!pan) {
        return res.status(400).json({ success: false, message: 'PAN is required' });
    }

    try {
        const Provider = require('../models/Provider');
        const exists = await Provider.findOne({ kycPanNumber: pan });
        if (exists) {
            return res.status(400).json({ success: false, message: 'PAN number is already registered with another account' });
        }

        await askService(res, { path: 'pan', body: { pan }, label: 'PAN', failed: 'PAN could not be verified. Please check the number.', kind: 'pan', number: pan });
    } catch (error) {
        console.error('PAN verification error:', error.message);
        res.status(500).json({ success: false, message: 'PAN verification failed. Please try again.' });
    }
};

// @desc    Verify GST
// @route   POST /api/v1/verify/gst
// @access  Private
const verifyGST = async (req, res) => {
    const { gstNumber } = req.body;

    if (!gstNumber) {
        return res.status(400).json({ success: false, message: 'GST number is required' });
    }

    try {
        const Provider = require('../models/Provider');
        const exists = await Provider.findOne({ gst: gstNumber });
        if (exists) {
            return res.status(400).json({ success: false, message: 'GST number is already registered with another account' });
        }

        await askService(res, { path: 'gst', body: { gstNumber }, label: 'GST', failed: 'GST number could not be verified. Please check it.', kind: 'gst', number: gstNumber });
    } catch (error) {
        console.error('GST verification error:', error.message);
        res.status(500).json({ success: false, message: 'GST verification failed. Please try again.' });
    }
};

// @desc    Initiate Aadhaar OKYC
// @route   POST /api/v1/verify/okyc/initiate
// @access  Private
const initiateOKYC = async (req, res) => {
    const { aadhaarNumber } = req.body;

    if (!aadhaarNumber || aadhaarNumber.length !== 12) {
        return res.status(400).json({ success: false, message: 'Valid 12-digit Aadhaar number is required' });
    }

    try {
        const Provider = require('../models/Provider');
        const exists = await Provider.findOne({ kycAadhaar: aadhaarNumber });
        if (exists) {
            return res.status(400).json({ success: false, message: 'Aadhaar number is already registered with another account' });
        }

        await askService(res, { path: 'okyc/initiate', body: { aadhaarNumber }, label: 'Aadhaar OTP', failed: 'Could not send the Aadhaar OTP. Please check the number.' });
    } catch (error) {
        console.error('Aadhaar OTP error:', error.message);
        res.status(500).json({ success: false, message: 'Could not send the Aadhaar OTP. Please try again.' });
    }
};

// @desc    Verify Aadhaar OKYC OTP
// @route   POST /api/v1/verify/okyc/verify
// @access  Private
const verifyOKYC = async (req, res) => {
    const { sessionId, otp, aadhaarNumber } = req.body;

    if (!sessionId || !otp || !aadhaarNumber) {
        return res.status(400).json({ success: false, message: 'Session ID, OTP and Aadhaar Number are required' });
    }

    try {
        await askService(res, { path: 'okyc/verify', body: { sessionId, otp, aadhaarNumber }, label: 'Aadhaar', failed: 'Wrong or expired OTP.', kind: 'aadhaar', number: aadhaarNumber });
    } catch (error) {
        console.error('Aadhaar verification error:', error.message);
        res.status(500).json({ success: false, message: 'Aadhaar verification failed. Please try again.' });
    }
};

// @desc    Verify Criminal Records
// @route   POST /api/v1/verify/criminal_verification
// @access  Private
const verifyCriminal = async (req, res) => {
    const { idNumber, name, address } = req.body; // e.g. Aadhaar or PAN number for search

    if (!idNumber) {
        return res.status(400).json({ success: false, message: 'ID number is required for criminal verification' });
    }
    if (!name || !address) {
        return res.status(400).json({ success: false, message: 'name and address are required for criminal verification' });
    }

    try {
        // The service accepts only name and address.
        await askService(res, { path: 'criminal_verification', body: { name, address }, label: 'Criminal record', failed: 'Criminal verification failed.' });
    } catch (error) {
        console.error('Criminal verification error:', error.message);
        res.status(500).json({ success: false, message: 'Criminal verification failed. Please try again.' });
    }
};

// @desc    Verify Driving Licence
// @route   POST /api/v1/verify/driving_licence
// @access  Private
const verifyDrivingLicence = async (req, res) => {
    const { dob } = req.body;
    const licence_number = String(req.body.licence_number || '').toUpperCase().replace(/[\s-]/g, '');

    if (!licence_number) {
        return res.status(400).json({ success: false, message: 'Driving licence number is required' });
    }
    if (!dob) {
        return res.status(400).json({ success: false, message: 'Date of birth (dob) is required' });
    }

    try {
        await askService(res, { path: 'driving_licence', body: { licence_number, dob }, label: 'Driving licence', failed: 'Driving licence could not be verified. Please check the details.', kind: 'license', number: licence_number });
    } catch (error) {
        console.error('Driving licence verification error:', error.message);
        res.status(500).json({ success: false, message: 'Driving licence verification failed. Please try again.' });
    }
};

module.exports = {
    verifyBank,
    verifyPAN,
    verifyGST,
    initiateOKYC,
    verifyOKYC,
    verifyCriminal,
    verifyDrivingLicence
};
