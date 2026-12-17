/**
 * Answers a failed request: what the person got wrong as a plain 400, and
 * anything else as the 500 it is.
 */
const answerError = (res, error) => {
    if (error?.name === 'ValidationError') {
        const first = Object.values(error.errors || {})[0];
        const field = String(first?.path || 'field').split('.').pop();
        let message = first?.message || 'Please check the form.';
        if (first?.kind === 'required') message = `Please fill in: ${field}.`;
        else if (first?.kind === 'enum') message = `Please choose a valid ${field}.`;
        else if (first?.name === 'CastError') message = `Please enter a valid ${field}.`;
        return res.status(400).json({ message });
    }
    if (error?.name === 'CastError') return res.status(400).json({ message: 'That item could not be found.' });
    if (error?.code === 11000) {
        const field = Object.keys(error.keyPattern || {})[0] || 'value';
        return res.status(400).json({ message: `This ${field} is already used by another account.` });
    }
    return res.status(500).json({ message: error.message });
};

module.exports = answerError;
