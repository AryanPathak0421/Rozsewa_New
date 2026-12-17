/**
 * Lets each key (a caller, a phone number) through `max` times per window.
 * Kept in this process: a brake on floods, not a lock.
 */
const limitPer = (keyOf, max, windowMs, message) => {
    const seen = new Map();
    return (req, res, next) => {
        const now = Date.now();
        if (seen.size > 5000) {
            for (const [k, times] of seen) if (!times.some(t => now - t < windowMs)) seen.delete(k);
        }
        const key = String(keyOf(req));
        const recent = (seen.get(key) || []).filter(t => now - t < windowMs);
        if (recent.length >= max) return res.status(429).json({ message });
        recent.push(now);
        seen.set(key, recent);
        return next();
    };
};

module.exports = limitPer;
