const axios = require('axios');

// The gateway's reply repeats the whole message, OTP included, and the log is
// read by people: only the last digits and the result go in it.
const logSent = (kind, number, data) =>
    console.log(`${kind} to ******${String(number).slice(-4)}: code=${data?.ErrorCode ?? '?'} ${data?.ErrorMessage ?? ''} job=${data?.JobId ?? '-'}`);

const smsGatewayOn = () => Boolean(process.env.SMS_GATEWAY_URL && process.env.SMS_GATEWAY_KEY);

// The shared SMS service. Never tried again, nor sent the old way, after a
// failure: the customer could get two texts.
const sendViaSmsGateway = async (phone, otp) => {
    const end = String(phone).slice(-4);
    try {
        const response = await fetch(`${process.env.SMS_GATEWAY_URL}/v1/send-otp`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.SMS_GATEWAY_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: String(phone), otp: String(otp), type: 'login' }),
            signal: AbortSignal.timeout(25000),
        });
        const answer = await response.json().catch(() => ({}));
        if (!response.ok || !answer.success) throw new Error(answer.message || `HTTP ${response.status}`);
        console.log(`OTP SMS (service) to ******${end}: accepted`);
        return { success: true, data: answer };
    } catch (error) {
        console.error(`OTP SMS (service) to ******${end} failed: ${error.message}`);
        return { success: false, error: error.message };
    }
};

/**
 * Send OTP via SMSINDIAHUB
 * @param {string} mobile - Mobile number with country code (e.g., 91xxxxxxxxxx)
 * @param {string} otp - The 6-digit OTP
 */
const sendSMSOTP = async (mobile, otp) => {
    if (smsGatewayOn()) return sendViaSmsGateway(mobile, otp);

    try {
        const apiKey = process.env.SMSINDIAHUB_API_KEY;
        const senderId = process.env.SMSINDIAHUB_SENDER_ID;
        const entityId = process.env.SMSINDIAHUB_ENTITY_ID;
        const templateId = process.env.SMSINDIAHUB_OTP_TEMPLATE_ID;
        const message = `Welcome to the Rozsewa powered by Appzeto.Your OTP for registration is ${otp}.BGADEC`;

        // Sanitize mobile number (remove + or any spaces)
        const cleanMobile = mobile.replace(/\D/g, '');

        // Ensure strictly 10 digits or 12 digits (if 91 is included)
        // SMSINDIAHUB usually expects 91 prefix for Indian numbers
        const targetNumber = cleanMobile.length === 10 ? `91${cleanMobile}` : cleanMobile;

        // API Endpoint for SMSINDIAHUB (Standard Push SMS)
        // Note: DLT params (entityid/dltTemplateId) are required for registered templates in India
        const url = `http://cloud.smsindiahub.in/vendorsms/pushsms.aspx?apikey=${apiKey}&msisdn=${targetNumber}&sid=${senderId}&msg=${encodeURIComponent(message)}&fl=0&gwid=2&entityid=${entityId}&dltTemplateId=${templateId}`;

        const response = await axios.get(url);

        logSent('OTP SMS', targetNumber, response.data);
        return { success: true, data: response.data };
    } catch (error) {
        console.error('Error sending SMS:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Send a custom SMS message via SMSINDIAHUB
 * @param {string} mobile - Mobile number with country code (e.g., 91xxxxxxxxxx)
 * @param {string} message - The message content to send
 */
const sendSMSMessage = async (mobile, message) => {
    try {
        const apiKey = process.env.SMSINDIAHUB_API_KEY;
        const senderId = process.env.SMSINDIAHUB_SENDER_ID;

        // Sanitize mobile number (remove + or any spaces)
        const cleanMobile = mobile.replace(/\D/g, '');

        // Ensure strictly 10 digits or 12 digits (if 91 is included)
        const targetNumber = cleanMobile.length === 10 ? `91${cleanMobile}` : cleanMobile;

        // API Endpoint for SMSINDIAHUB (Standard Push SMS)
        const url = `http://cloud.smsindiahub.in/vendorsms/pushsms.aspx?apikey=${apiKey}&msisdn=${targetNumber}&sid=${senderId}&msg=${encodeURIComponent(message)}&fl=0&gwid=2`;

        const response = await axios.get(url);

        logSent('SMS', targetNumber, response.data);
        return { success: true, data: response.data };
    } catch (error) {
        console.error('Error sending SMS message:', error.message);
        return { success: false, error: error.message };
    }
};

module.exports = { sendSMSOTP, sendSMSMessage };
