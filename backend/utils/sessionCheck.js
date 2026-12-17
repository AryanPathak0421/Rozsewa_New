const STAFF = ['supervisor', 'employee', 'field_staff'];

/**
 * Why an otherwise valid login must not be honoured, or null.
 *
 * One answer for every door (API, chat, live socket, sign-in), because each
 * used to check for itself and only ever looked at blocked customers.
 */
const accountProblem = async (user) => {
    if (user.isActive === false) return 'Your account has been blocked. Please contact support.';
    if (STAFF.includes(user.role)) {
        // Switching staff off in HRM changes the Employee record, not the login.
        const staff = await require('../models/Employee').findOne({ userId: user._id }).select('isActive').lean();
        if (staff && staff.isActive === false) return 'Your staff account is not active. Please contact the admin.';
    }
    return null;
};

/** A login made before the password was last changed. Token times are whole seconds. */
const isFromBeforePasswordChange = (account, decoded) =>
    !!account.passwordChangedAt && (decoded.iat || 0) < Math.floor(new Date(account.passwordChangedAt).getTime() / 1000);

module.exports = { accountProblem, isFromBeforePasswordChange };
