const Provider = require('../models/Provider');
const Booking = require('../models/Booking');
const Lead = require('../models/Lead');
const LeadDispute = require('../models/LeadDispute');
const InstaJob = require('../models/InstaJob');
const User = require('../models/User');
const ProviderSubscription = require('../models/ProviderSubscription');

// Sewaks on the Verify Sewaks page.
const PENDING_SEWAKS = {
    providerCategory: 'sewak',
    kycVerified: false,
    $or: [
        { kycSubmitted: true },
        { status: 'pending', kycStatus: { $in: ['draft', 'submitted', 'under_review', 'partially_approved'] } }
    ]
};

const count = (model, query) => () => require(`../models/${model}`).countDocuments(query);
const pendingBookings = count('Booking', { status: 'pending' });

/**
 * Admin menu item → how many things wait there for the admin. Each reads the
 * same status its page does, so the number goes down as the work is done.
 */
const WAITING = {
    '/admin/bazaar': count('BazaarAd', { status: 'pending_review' }),
    '/admin/bookings': pendingBookings,
    '/admin/dispatch': pendingBookings,
    '/admin/emergency': count('EmergencyAlert', { status: 'pending' }),
    // Leads no partner has taken yet, and refund disputes to decide.
    '/admin/leads': async () => {
        const [leads, disputes] = await Promise.all([
            Lead.countDocuments({ status: 'available' }),
            LeadDispute.countDocuments({ adminDecision: 'pending' })
        ]);
        return leads + disputes;
    },
    '/admin/insta-work': () => InstaJob.countDocuments({ status: { $in: InstaJob.PRE_ACCEPTANCE } }),
    '/admin/withdrawals': count('Withdrawal', { status: 'pending' }),
    '/admin/reports': count('Complaint', { status: 'open' }),
    '/admin/provider-reports': () => Booking.countDocuments({ 'adminRequest.status': 'pending' }),
    '/admin/user-feedback': count('AppFeedback', { status: 'new' }),
    '/admin/support': count('SupportTicket', { status: { $in: ['pending', 'open'] } }),
    '/admin/providers': () => Provider.countDocuments({
        providerCategory: { $ne: 'sewak' },
        $or: [{ status: 'pending' }, { status: { $ne: 'suspended' }, kycSubmitted: true, kycVerified: false }]
    }),
    '/admin/verify-sewaks': () => Provider.countDocuments(PENDING_SEWAKS),
    '/admin/service-requests': count('ServiceRequest', { status: 'pending' }),
    '/admin/benefit-policies': count('BenefitRequest', { status: 'pending' }),
    '/admin/sewak-enquiries': count('SewakEnquiry', { status: 'pending' }),
    '/admin/verify-employees': count('Employee', { status: 'pending' }),
    '/admin/verify-combos': count('Combo', { status: 'pending' }),
    '/admin/skill-sessions': count('SkillSession', { status: 'pending' }),
    '/admin/training-records': count('TrainingRecord', { status: 'pending' }),
    '/admin/kit-orders': count('KitOrder', { status: 'pending' }),
    '/admin/provider-banners': count('ProviderBanner', { status: { $in: ['Pending Approval', 'Banner Design Required'] } }),
};

/** Nothing to approve on these: they count what is new since the page was last opened. */
const NEW_SINCE = {
    '/admin/users': ['users', (since) => User.countDocuments({ role: 'customer', createdAt: { $gt: since } })],
    '/admin/provider-subscriptions': ['subscriptions', (since) => ProviderSubscription.countDocuments({ pricePaid: { $gt: 0 }, createdAt: { $gt: since } })],
};

const readTime = (value) => {
    const time = typeof value === 'string' ? new Date(value) : null;
    return time && !Number.isNaN(time.getTime()) ? time : null;
};

// @desc    What is waiting in each section of the admin menu
// @route   GET /api/admin/sidebar-counts?users=<time>&subscriptions=<time>
// @access  Private/Admin
const getSidebarCounts = async (req, res) => {
    const now = new Date().toISOString();
    // None saved means all, as in the menu.
    const allowed = req.user.role === 'admin' && req.user.permissions?.length ? req.user.permissions : null;

    const jobs = Object.entries(WAITING);
    for (const [path, [key, read]] of Object.entries(NEW_SINCE)) {
        const since = readTime(req.query[key]);
        if (since) jobs.push([path, () => read(since)]);
    }

    const counts = {};
    await Promise.all(jobs.filter(([path]) => !allowed || allowed.includes(path)).map(async ([path, read]) => {
        try {
            counts[path] = await read();
        } catch (error) {
            // One that fails must not take the other numbers away.
            console.error(`Sidebar count failed for ${path}:`, error.message);
        }
    }));
    res.json({ counts, now });
};

module.exports = { getSidebarCounts, WAITING, PENDING_SEWAKS };
