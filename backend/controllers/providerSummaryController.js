const Provider = require('../models/Provider');
const Service = require('../models/Service');
const Category = require('../models/Category');
const Combo = require('../models/Combo');
const Staff = require('../models/Staff');
const SupportTicket = require('../models/SupportTicket');
const ProviderBanner = require('../models/ProviderBanner');
const Lead = require('../models/Lead');
const SkillSession = require('../models/SkillSession');
const KitOrder = require('../models/KitOrder');
const Booking = require('../models/Booking');
const { Wallet } = require('../models/Wallet');
const { spendableOf, freeLeftOf, freeServiceBase, getSettingVal } = require('./leadController');

// A Sewak works from the admin's catalogue, so what they offer is the priced
// services of their category, narrowed to the ones they picked — the same list
// their Services page shows.
const sewakServiceCount = async (provider) => {
    const category = await Category.findById(provider.vendorType).select('services').lean();
    const key = (n) => String(n || '').trim().toLowerCase();
    const picked = new Set((provider.subServices || []).map(key));
    return (category?.services || []).filter(s =>
        (!s.visibleTo || s.visibleTo === 'both' || s.visibleTo === 'sewak')
        && Number(s.basePrice) > 0
        && (picked.size === 0 || picked.has(key(s.name)))).length;
};

const todayInIndia = () => new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' });

// @desc    One line of live status for each tile under "Manage your business"
// @route   GET /api/provider/business-summary
// @access  Private (Provider)
const getBusinessSummary = async (req, res) => {
    try {
        const id = req.user._id;
        const provider = await Provider.findById(id)
            .select('providerCategory availability is24x7 isEmergencyEnabled kycVerified documents.id documents.status freeTrial isSubscribed subscriptionExpiry vendorType subServices')
            .lean();
        if (!provider) return res.status(404).json({ message: 'Provider not found' });
        const sewak = provider.providerCategory === 'sewak';
        const now = new Date();

        const [wallet, base, minBalance, services, comboOnly, combos, staff, onLeave, tickets, running, waiting, ratings, sessions, kits] = await Promise.all([
            Wallet.findOne({ providerId: id }).lean(),
            freeServiceBase(),
            getSettingVal('lead_min_wallet_balance', 200),
            sewak ? sewakServiceCount(provider) : Service.countDocuments({ providerId: id }),
            Service.countDocuments({ providerId: id, visible: false }),
            Combo.countDocuments({ providerId: id }),
            Staff.countDocuments({ providerId: id }),
            Staff.countDocuments({ providerId: id, status: 'On Leave' }),
            SupportTicket.countDocuments({ providerId: id, status: { $in: ['pending', 'open'] } }),
            ProviderBanner.countDocuments({ provider: id, status: 'Active', $or: [{ endDate: null }, { endDate: { $gte: now } }] }),
            ProviderBanner.countDocuments({ provider: id, status: { $in: ['Pending Approval', 'Banner Design Required'] } }),
            Booking.aggregate([
                { $match: { providerId: provider._id, rating: { $gt: 0 } } },
                { $group: { _id: null, total: { $sum: 1 }, average: { $avg: '$rating' } } }
            ]),
            sewak ? SkillSession.countDocuments({ sewakId: id, status: { $in: ['pending', 'scheduled'] } }) : 0,
            sewak ? KitOrder.countDocuments({ sewakId: id, status: { $in: ['pending', 'confirmed', 'dispatched'] } }) : 0
        ]);

        // Leads follow the same two rules as the Leads page: a free service
        // left, or enough money in the wallet to be shown any.
        const freeLeft = freeLeftOf(provider, base);
        const needsBalance = !sewak && freeLeft === 0 && spendableOf(wallet) < Number(minBalance);
        const open = sewak || needsBalance ? 0 : await Lead.countDocuments({
            status: { $in: ['available', 'partially_unlocked'] },
            nearbyProviders: id,
            declinedProviders: { $ne: id },
            unlockedProviders: { $ne: id },
            expiry: { $gt: now }
        });

        const today = (provider.availability || []).find(d => d.day === todayInIndia());
        const docs = provider.documents || [];
        const prepaid = Number(wallet?.balance) || 0;

        res.json({
            services: { total: services, comboOnly, combos, fromCatalogue: sewak },
            hours: {
                always: !!(provider.is24x7 || provider.isEmergencyEnabled),
                saved: (provider.availability || []).length > 0,
                today: today?.isActive ? { start: today.startTime, end: today.endTime } : null
            },
            wallet: {
                withdrawable: Math.max(Number(wallet?.availableBalance) || 0, 0),
                due: Math.max(-prepaid, 0)
            },
            leads: { open, needsBalance },
            reviews: { total: ratings[0]?.total || 0, average: Number((ratings[0]?.average || 0).toFixed(1)) },
            staff: { total: staff, onLeave },
            plan: { active: !!provider.isSubscribed, until: provider.subscriptionExpiry || null, freeLeft },
            documents: {
                approved: !!provider.kycVerified,
                rejected: docs.filter(d => d.status === 'rejected').length,
                pending: docs.filter(d => d.status === 'pending').length
            },
            promotions: { running, waiting },
            support: { open: tickets },
            skillSessions: { upcoming: sessions },
            kits: { active: kits }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = { getBusinessSummary };
