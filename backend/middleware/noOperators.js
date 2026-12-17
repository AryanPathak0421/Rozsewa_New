/**
 * Refuses a JSON body carrying database operators ({"$ne": null}).
 *
 * A login that looked an account up by `identifier` matched anyone when it was
 * sent an operator in place of the text. No screen ever sends a key starting
 * with "$", so one is refused wherever it appears.
 */
const hasOperator = (v, depth = 0) => {
    if (!v || typeof v !== 'object') return false;
    // Deeper than any real request body nests: too deep to vet, so refuse it
    // rather than wave an operator hidden below the limit straight through.
    if (depth > 12) return true;
    return Object.entries(v).some(([k, val]) => (!Array.isArray(v) && k.startsWith('$')) || hasOperator(val, depth + 1));
};

module.exports = (req, res, next) => (hasOperator(req.body)
    ? res.status(400).json({ message: 'Invalid request.' })
    : next());
