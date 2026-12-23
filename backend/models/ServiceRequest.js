const mongoose = require('mongoose');

/**
 * A service a partner offers that RozSewa's own list does not have. It stays
 * here, apart from the services customers see, until admin approves it; only
 * then is a Service made from it.
 */
const serviceRequestSchema = mongoose.Schema({
    providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, index: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    category: { type: String },
    name: { type: String, required: true },
    // The name as it is compared, so one partner can't ask for it twice.
    nameKey: { type: String, required: true },
    subcategory: { type: String },
    description: { type: String },
    price: { type: Number, default: 0 },
    duration: { type: String },
    serviceType: { type: [String], default: ['home'] },
    image: { type: String },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    rejectionReason: { type: String },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId },
    reviewedAt: { type: Date },
    // The service made from it, once approved.
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service' }
}, { timestamps: true });

serviceRequestSchema.index({ providerId: 1, nameKey: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

module.exports = mongoose.model('ServiceRequest', serviceRequestSchema);
