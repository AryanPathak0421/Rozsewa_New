const crypto = require('crypto');
const RequestLock = require('../models/RequestLock');

const WINDOW_MS = 60 * 1000;
const WAIT_MS = 10 * 1000;

/**
 * Carries out the same booking request once.
 *
 * A double tap, or a retry after a slow network, sends the identical request
 * again and used to make a second booking. The first one through holds a lock
 * (unique in the database, so it works across servers); the others wait for it
 * and are answered with the booking it made. If it failed, the next one tries.
 *
 * `keyOf(req)` lists what makes two requests the same.
 */
const once = (keyOf) => async (req, res, next) => {
    const _id = crypto.createHash('sha256').update(JSON.stringify([req.baseUrl + req.route.path, ...keyOf(req)])).digest('hex');
    try {
        const giveUpAt = Date.now() + WAIT_MS;
        while (Date.now() < giveUpAt) {
            try {
                await RequestLock.create({ _id, expiresAt: new Date(Date.now() + WINDOW_MS) });
                return carryOut(_id, res, next);
            } catch (err) {
                if (err.code !== 11000) throw err;
            }

            const held = await RequestLock.findById(_id).lean();
            if (held?.bookingId || (held && held.expiresAt <= new Date())) {
                const booking = held.bookingId && held.expiresAt > new Date()
                    ? await require('../models/Booking').findById(held.bookingId)
                    : null;
                if (booking && booking.status !== 'cancelled') {
                    return res.status(200).json({ message: 'Already booked.', booking, notifiedCount: held.notifiedCount, duplicate: true });
                }
                // Cancelled or long past: this is a new request.
                await RequestLock.deleteOne({ _id, expiresAt: held.expiresAt });
            } else {
                await new Promise(r => setTimeout(r, 150));
            }
        }
        return res.status(409).json({ message: 'This request is still being processed. Please check My Bookings.' });
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
};

const carryOut = (_id, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
        const made = res.statusCode < 300 && body?.booking?._id;
        const settle = made
            ? RequestLock.updateOne({ _id }, { $set: { bookingId: made, notifiedCount: body.notifiedCount } })
            : RequestLock.deleteOne({ _id });
        settle.catch(err => console.error('[once] lock update failed:', err.message)).finally(() => json(body));
        return res;
    };
    next();
};

module.exports = once;
