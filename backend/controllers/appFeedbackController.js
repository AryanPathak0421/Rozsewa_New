const mongoose = require('mongoose');
const AppFeedback = require('../models/AppFeedback');
const { APP_FEEDBACK_TOPICS, APP_FEEDBACK_STATUSES } = AppFeedback;

const DAILY_LIMIT = 5;

// @desc    Send feedback about RozSewa
// @route   POST /api/app-feedback
// @access  Signed in
const createAppFeedback = async (req, res) => {
    try {
        const rating = Number(req.body?.rating);
        const topic = String(req.body?.topic || 'app');
        const message = String(req.body?.message || '').trim();

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ message: 'Please choose a rating from 1 to 5.' });
        }
        if (!APP_FEEDBACK_TOPICS.includes(topic)) {
            return res.status(400).json({ message: 'Please choose what your feedback is about.' });
        }
        if (message.length < 5) return res.status(400).json({ message: 'Please write a few words.' });
        if (message.length > 1000) return res.status(400).json({ message: 'Please keep it under 1000 characters.' });

        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const today = await AppFeedback.countDocuments({ userId: req.user._id, createdAt: { $gte: since } });
        if (today >= DAILY_LIMIT) {
            return res.status(429).json({ message: 'Thanks! You have already sent feedback several times today.' });
        }

        const doc = await AppFeedback.create({
            userId: req.user._id,
            userRole: req.user.role || 'customer',
            name: req.user.name || req.user.ownerName || req.user.shopName || '',
            mobile: req.user.mobile || '',
            rating,
            topic,
            message,
        });
        res.status(201).json({ id: String(doc._id), message: 'Thank you for your feedback!' });
    } catch (error) {
        res.status(500).json({ message: 'Could not send your feedback' });
    }
};

const shape = (f) => ({
    id: String(f._id),
    rating: f.rating,
    topic: f.topic,
    message: f.message,
    status: f.status,
    createdAt: f.createdAt,
    user: { id: String(f.userId), name: f.name, mobile: f.mobile, role: f.userRole },
});

// @desc    Feedback list with summary figures (admin)
// @route   GET /api/admin/app-feedback?status=&rating=&topic=&page=&limit=
const listAppFeedback = async (req, res) => {
    try {
        const { status, rating, topic } = req.query;
        const filter = {};
        if (APP_FEEDBACK_STATUSES.includes(status)) filter.status = status;
        if (APP_FEEDBACK_TOPICS.includes(topic)) filter.topic = topic;
        if (/^[1-5]$/.test(String(rating || ''))) filter.rating = Number(rating);

        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
        const page = Math.max(1, Number(req.query.page) || 1);

        const [items, total, summary] = await Promise.all([
            AppFeedback.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            AppFeedback.countDocuments(filter),
            AppFeedback.aggregate([
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        newCount: { $sum: { $cond: [{ $eq: ['$status', 'new'] }, 1, 0] } },
                        avg: { $avg: '$rating' },
                        r1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
                        r2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
                        r3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
                        r4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
                        r5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
                    }
                }
            ]),
        ]);
        const s = summary[0] || {};
        res.json({
            items: items.map(shape),
            page,
            pages: Math.max(1, Math.ceil(total / limit)),
            total,
            stats: {
                total: s.total || 0,
                newCount: s.newCount || 0,
                avgRating: s.avg ? Math.round(s.avg * 10) / 10 : 0,
                byRating: { 1: s.r1 || 0, 2: s.r2 || 0, 3: s.r3 || 0, 4: s.r4 || 0, 5: s.r5 || 0 },
            },
        });
    } catch (error) {
        res.status(500).json({ message: 'Could not load feedback' });
    }
};

// @desc    Mark feedback new / read / resolved (admin)
// @route   PATCH /api/admin/app-feedback/:id
const updateAppFeedbackStatus = async (req, res) => {
    try {
        const { status } = req.body || {};
        if (!APP_FEEDBACK_STATUSES.includes(status)) return res.status(400).json({ message: 'Status must be new, read or resolved' });
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Feedback not found' });
        const doc = await AppFeedback.findByIdAndUpdate(req.params.id, { status }, { new: true }).lean();
        if (!doc) return res.status(404).json({ message: 'Feedback not found' });
        res.json(shape(doc));
    } catch (error) {
        res.status(500).json({ message: 'Could not update feedback' });
    }
};

module.exports = { createAppFeedback, listAppFeedback, updateAppFeedbackStatus };
