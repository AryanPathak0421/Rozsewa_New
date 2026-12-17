const mongoose = require('mongoose');

const IST_MS = 5.5 * 60 * 60 * 1000;
const MAX_QTY = 100;
const MAX_DAYS_AHEAD = 365;

/**
 * What is wrong with a booking's date and time, or null.
 *
 * Accepted as the app sends them: "YYYY-MM-DD" with "10:00 AM" or "18:30", both
 * Indian time, or "ASAP" for both. Anything else went into the database as it
 * came and broke reminders, reports and the partner's calendar.
 */
const scheduleProblem = (date, time) => {
    if (date === 'ASAP' && time === 'ASAP') return null;

    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
    const day = d && new Date(Date.UTC(+d[1], +d[2] - 1, +d[3]));
    // Date.UTC turns 31 February into March; a real date comes back unchanged.
    if (!day || day.toISOString().slice(0, 10) !== date) return 'Please choose a valid date.';

    const t = /^(\d{1,2}):([0-5]\d)(?:\s*(AM|PM))?$/i.exec(String(time || ''));
    let hour = t ? +t[1] : NaN;
    if (t && t[3]) {
        if (hour < 1 || hour > 12) return 'Please choose a valid time.';
        hour = (hour % 12) + (t[3].toUpperCase() === 'PM' ? 12 : 0);
    }
    if (!(hour >= 0 && hour <= 23)) return 'Please choose a valid time.';

    const at = day.getTime() + (hour * 60 + +t[2]) * 60000 - IST_MS;
    // A few minutes' grace for a slot that began while the customer was paying.
    if (at < Date.now() - 15 * 60000) return 'That time has already passed. Please choose a later one.';
    if (at > Date.now() + MAX_DAYS_AHEAD * 864e5) return 'Please choose a date within the next year.';
    return null;
};

/** What is wrong with a new booking request, or null. */
const bookingProblem = ({ serviceName, serviceId, address, bookingDate, bookingTime, items, customerOffer }) => {
    if (!String(serviceName || '').trim()) return 'Please choose a service.';
    if (!String(address || '').trim()) return 'Please choose an address.';

    const isCatalogId = (id) => mongoose.Types.ObjectId.isValid(String(id || ''));
    const lines = Array.isArray(items) ? items : [];
    // Prices come from the catalog. An id that is not in it was priced by
    // whatever the request said.
    if (!(lines.length ? lines.every(i => isCatalogId(i?.id)) : isCatalogId(serviceId))) {
        return 'This service could not be found. Please choose it again.';
    }
    const badQty = lines.some(i => i.qty !== undefined && !(Number.isInteger(Number(i.qty)) && Number(i.qty) >= 1 && Number(i.qty) <= MAX_QTY));
    if (badQty) return `Quantity must be a whole number from 1 to ${MAX_QTY}.`;
    if (customerOffer !== undefined && customerOffer !== null && !(Number(customerOffer) >= 1)) return 'Invalid offer amount.';

    return scheduleProblem(bookingDate, bookingTime);
};

module.exports = { bookingProblem, scheduleProblem };
