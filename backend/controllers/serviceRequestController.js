const mongoose = require('mongoose');
const ServiceRequest = require('../models/ServiceRequest');
const Service = require('../models/Service');
const Provider = require('../models/Provider');
const Category = require('../models/Category');
const { serviceRules } = require('./serviceController');
const { releaseServiceImage } = require('../utils/serviceImageCleanup');
const { adminRecipients } = require('../utils/adminRecipients');

const { normalizeKey, categoryCatalogFor, findInCatalog, validImage, servicePriceError, cleanServiceTypes } = serviceRules;
const MAX_WAITING = 10;
const text = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

// Never awaited: a slow push must not hold up the reply.
const notify = (id, role, title, body, link) => {
    const { sendNotificationToUser } = require('../config/notificationService');
    Promise.resolve(sendNotificationToUser(id, role, { title, body, data: { type: 'service_request', link } }))
        .catch(err => console.log('Service request notification failed (skipping):', err.message));
};

const alreadyOffers = async (providerId, key) =>
    (await Service.find({ providerId }).select('name').lean()).some(s => normalizeKey(s.name) === key);

// @desc    Ask to offer a service RozSewa's list does not have
// @route   POST /api/services/requests
// @access  Private (Partner)
const createServiceRequest = async (req, res) => {
    try {
        const provider = await Provider.findById(req.user._id).lean();
        if (!provider || provider.providerCategory === 'sewak') {
            return res.status(403).json({ message: 'Only a partner can add their own service.' });
        }
        const catalog = await categoryCatalogFor(provider);
        if (!catalog) return res.status(400).json({ message: 'Choose your service category first.' });

        const name = text(req.body.name);
        const description = text(req.body.description);
        const duration = text(req.body.duration);
        if (name.length < 3 || name.length > 60) return res.status(400).json({ message: 'Service name must be 3 to 60 characters.' });
        if (description.length > 500) return res.status(400).json({ message: 'Keep the description under 500 characters.' });
        if (!validImage(req.body.image)) return res.status(400).json({ message: 'Service photo must be an uploaded image' });

        const leadBased = catalog.category.businessModel === 'lead';
        if (!leadBased) {
            const priceError = servicePriceError(req.body.price);
            if (priceError) return res.status(400).json({ message: priceError });
            if (!duration || duration.length > 30) return res.status(400).json({ message: 'Choose how long the job takes.' });
        }

        const nameKey = normalizeKey(name);
        if (findInCatalog(catalog, name)) {
            return res.status(409).json({ message: `${name} is already in RozSewa's list. Add it from there.` });
        }
        if (await alreadyOffers(provider._id, nameKey)) return res.status(409).json({ message: `You already offer ${name}.` });
        if (await ServiceRequest.exists({ providerId: provider._id, nameKey, status: 'pending' })) {
            return res.status(409).json({ message: `${name} is already waiting for approval.` });
        }
        if (await ServiceRequest.countDocuments({ providerId: provider._id, status: 'pending' }) >= MAX_WAITING) {
            return res.status(400).json({ message: `You have ${MAX_WAITING} services waiting. Please wait for those first.` });
        }

        const request = await ServiceRequest.create({
            providerId: provider._id,
            categoryId: catalog.category._id,
            category: catalog.category.name,
            name,
            nameKey,
            subcategory: text(req.body.subcategory) || undefined,
            description,
            price: leadBased ? 0 : Number(req.body.price),
            duration: duration || undefined,
            serviceType: cleanServiceTypes(req.body.serviceType) || ['home'],
            image: req.body.image || undefined
        });
        res.status(201).json(request);

        const shop = provider.shopName || provider.ownerName;
        adminRecipients()
            .then(admins => admins.forEach(a => notify(a._id, 'admin', 'New service to approve', `${shop} wants to offer "${name}".`, '/admin/service-requests')))
            .catch(() => {});
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ message: 'This service is already waiting for approval.' });
        res.status(500).json({ message: error.message });
    }
};

// @desc    My requests that are waiting or were not approved
// @route   GET /api/services/requests
// @access  Private (Partner)
const getMyServiceRequests = async (req, res) => {
    try {
        res.json(await ServiceRequest.find({ providerId: req.user._id, status: { $ne: 'approved' } })
            .select('-reviewedBy').sort({ createdAt: -1 }).limit(50).lean());
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Withdraw a waiting request, or clear one that was not approved
// @route   DELETE /api/services/requests/:id
// @access  Private (Partner)
const withdrawServiceRequest = async (req, res) => {
    try {
        const gone = mongoose.Types.ObjectId.isValid(req.params.id) && await ServiceRequest.findOneAndDelete({
            _id: req.params.id, providerId: req.user._id, status: { $ne: 'approved' }
        });
        if (!gone) return res.status(404).json({ message: 'Request not found.' });
        if (gone.image) releaseServiceImage(gone.image);
        res.json({ message: 'Request removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Partners' own services, by status
// @route   GET /api/admin/service-requests?status=pending
// @access  Private (Admin)
const listServiceRequests = async (req, res) => {
    try {
        const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
        const [items, pending] = await Promise.all([
            ServiceRequest.find({ status }).sort({ createdAt: status === 'pending' ? 1 : -1 }).limit(200)
                .populate('providerId', 'shopName ownerName mobile city vendorCode').lean(),
            ServiceRequest.countDocuments({ status: 'pending' })
        ]);
        res.json({ items, pending });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Approve (puts it on sale) or reject (with a reason) a request
// @route   PATCH /api/admin/service-requests/:id   { status, reason }
// @access  Private (Admin)
const reviewServiceRequest = async (req, res) => {
    try {
        const { status } = req.body;
        const reason = text(req.body.reason).slice(0, 300);
        if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ message: 'Approve or reject the service.' });
        if (status === 'rejected' && !reason) return res.status(400).json({ message: 'Tell the partner why.' });

        const request = mongoose.Types.ObjectId.isValid(req.params.id) && await ServiceRequest.findById(req.params.id).lean();
        if (!request) return res.status(404).json({ message: 'Request not found. The partner may have withdrawn it.' });

        let leadBased = false;
        if (status === 'approved') {
            const provider = await Provider.findById(request.providerId).select('vendorType').lean();
            if (!provider) return res.status(404).json({ message: 'This partner no longer exists.' });
            if (String(provider.vendorType) !== String(request.categoryId)) {
                return res.status(409).json({ message: 'The partner has changed their category since. Reject this and ask them to send it again.' });
            }
            leadBased = (await Category.findById(request.categoryId).select('businessModel').lean())?.businessModel === 'lead';
        }

        // Claimed first, so two admins (or two taps) can't both approve it.
        const claimed = await ServiceRequest.findOneAndUpdate(
            { _id: request._id, status: 'pending' },
            { status, rejectionReason: status === 'rejected' ? reason : undefined, reviewedBy: req.user._id, reviewedAt: new Date() },
            { new: true }
        );
        if (!claimed) return res.status(409).json({ message: 'This request was already reviewed.' });

        if (status === 'approved') {
            try {
                if (!await alreadyOffers(request.providerId, request.nameKey)) {
                    const service = await Service.create({
                        providerId: request.providerId,
                        name: request.name,
                        description: request.description,
                        category: request.category,
                        subcategory: request.subcategory,
                        price: leadBased ? 0 : request.price,
                        duration: request.duration,
                        serviceType: request.serviceType,
                        image: request.image,
                        visible: true
                    });
                    claimed.serviceId = service._id;
                    await claimed.save();
                    // Partners who picked services at registration keep a list of
                    // what they offer; leads are matched on it.
                    await Provider.updateOne(
                        { _id: request.providerId, 'subServices.0': { $exists: true } },
                        { $addToSet: { subServices: request.name } }
                    );
                }
            } catch (err) {
                // Not on sale: back to waiting, so it can be approved again.
                if (!claimed.serviceId) await ServiceRequest.updateOne({ _id: request._id }, { status: 'pending', $unset: { reviewedAt: 1, reviewedBy: 1 } });
                throw err;
            }
        }

        res.json(claimed);
        notify(request.providerId, 'provider',
            status === 'approved' ? 'Your service is on sale' : 'Your service was not approved',
            status === 'approved' ? `"${request.name}" is approved. Customers can see it now.` : `"${request.name}": ${reason}`,
            '/provider/services');
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = { createServiceRequest, getMyServiceRequests, withdrawServiceRequest, listServiceRequests, reviewServiceRequest };
