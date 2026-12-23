/**
 * Who trains this Sewak: the trainer of their next booked session, or, until
 * one is booked, a trainer of their category at a centre in their city.
 */
const SkillSession = require('../models/SkillSession');
const TrainingCenter = require('../models/TrainingCenter');
const Trainer = require('../models/Trainer');
const { normalizeCity } = require('./skillSessionAllocator');

const details = (trainer, centre, session = null) => ({
    name: trainer.name,
    phone: trainer.mobile,
    centreName: centre?.name || '',
    address: centre?.address || '',
    centrePhone: centre?.contactNumber || '',
    session: session && {
        serviceName: session.serviceName, date: session.scheduledDate, time: session.scheduledTime, mode: session.mode
    }
});

const trainerFor = async (provider) => {
    if (!provider.kycVerified) return null;
    const session = await SkillSession.findOne({ sewakId: provider._id, status: 'scheduled', trainerId: { $ne: null } })
        .sort({ scheduledDate: 1, scheduledTime: 1 })
        .populate('trainerId', 'name mobile').populate('centerId', 'name address contactNumber').lean();
    if (session?.trainerId) return details(session.trainerId, session.centerId, session);

    const categoryId = provider.vendorType?._id || provider.vendorType;
    const city = normalizeCity(provider.city);
    if (!categoryId || !city) return null;
    // The same rule the trainer's own panel uses: the trainer's category, and
    // the centre's cities (none set means every city).
    const centres = await TrainingCenter.find({ isActive: true, $or: [{ citiesNormalized: city }, { citiesNormalized: { $size: 0 } }] })
        .select('name address contactNumber').sort({ createdAt: 1 }).lean();
    if (!centres.length) return null;
    const trainer = await Trainer.findOne({ isActive: true, categories: categoryId, trainingCenter: { $in: centres.map(c => c._id) } })
        .select('name mobile trainingCenter').sort({ createdAt: 1 }).lean();
    return trainer ? details(trainer, centres.find(c => String(c._id) === String(trainer.trainingCenter))) : null;
};

module.exports = { trainerFor };
