/**
 * A partner never receives the customer's OTPs.
 *
 * The start, completion and workshop OTPs are sent to the customer, who
 * tells them to the partner at that moment; that is the whole check. The
 * partner's booking responses used to carry the codes themselves, so a
 * partner could read them off the app and start or complete a job (or
 * take an item away) without the customer.
 *
 * For a provider, every booking in a response loses its OTPs and gains a
 * flag instead (startOtpSent / endOtpSent / workshop.pickupOtpSent /
 * workshop.returnOtpSent), which is all the partner's screens need.
 */

/**
 * The area of an address, without the house and street: what a partner needs to
 * decide on a job, not what they need to turn up at the door.
 */
const areaOf = (address) => {
    const parts = String(address || '').split(',').map(p => p.trim()).filter(Boolean);
    const keep = parts.length >= 5 ? 3 : parts.length >= 3 ? 2 : parts.length - 1;
    return keep > 0 ? parts.slice(-keep).join(', ') : 'Full address shown after you accept';
};

const idOf = (v) => String((v && v._id) || v || '');

/**
 * Until a partner accepts, they see who and roughly where, not the customer's
 * phone, street address or exact pin. Every nearby partner is shown an open
 * job, so anything in it reaches people who never take it.
 */
const hideContact = (b, viewerId) => {
    const accepted = b.status !== 'pending' && !(b.status === 'cancelled' && !b.acceptedAt && !b.onTheWayAt);
    if (accepted || idOf(b.userId) === String(viewerId || '')) return b;
    const out = { ...b, address: areaOf(b.address) };
    // Often holds a phone number or directions to the door.
    delete out.customerNotes;
    const who = plain(b.userId);
    if (who && typeof who === 'object' && who._id) out.userId = { _id: who._id, name: who.name || who.ownerName };
    const at = plain(b.location)?.coordinates;
    if (Array.isArray(at) && at.length === 2) {
        out.location = { type: 'Point', coordinates: at.map(n => Math.round(Number(n) * 100) / 100) };
    }
    return out;
};

const plain = (v) => (v && typeof v.toJSON === 'function' && !(v instanceof Date) ? v.toJSON() : v);

const scrubBooking = (b) => {
    const out = { ...b };
    if ('startOTP' in out) { out.startOtpSent = !!out.startOTP; delete out.startOTP; }
    if ('endOTP' in out) { out.endOtpSent = !!out.endOTP; delete out.endOTP; }
    if (out.workshop && typeof out.workshop === 'object') {
        const w = { ...plain(out.workshop) };
        w.pickupOtpSent = !!w.pickupOTP;
        w.returnOtpSent = !!w.returnOTP;
        delete w.pickupOTP;
        delete w.returnOTP;
        out.workshop = w;
    }
    return out;
};

const looksLikeBooking = (o) => o && typeof o === 'object' && ('startOTP' in o || 'endOTP' in o || 'workshop' in o);

/** Scrubs a response body: a booking, a list of them, or an object holding them. */
const scrub = (body, depth = 0, viewerId = null) => {
    const v = plain(body);
    if (Array.isArray(v)) return v.map(item => scrub(item, depth, viewerId));
    if (!v || typeof v !== 'object' || v instanceof Date) return v;
    if (looksLikeBooking(v)) return hideContact(scrubBooking(v), viewerId);
    if (depth >= 2) return v;
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = scrub(val, depth + 1, viewerId);
    return out;
};

/** Router middleware: applies to whatever the route answers, for providers only. */
const hideBookingOtpsFromProviders = (req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => json(req.user && req.user.role === 'provider' ? scrub(body, 0, req.user._id) : body);
    next();
};

module.exports = { hideBookingOtpsFromProviders, scrub, areaOf };
