/**
 * One-off: erases the readable staff passwords older versions saved in
 * users.plainPassword. Logins are unaffected (the hash in `password` stays).
 *
 *   node scripts/removePlainPasswords.js           counts only
 *   node scripts/removePlainPasswords.js --apply   erases them
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    const users = mongoose.connection.collection('users');
    const query = { plainPassword: { $exists: true } };
    if (process.argv.includes('--apply')) {
        const r = await users.updateMany(query, { $unset: { plainPassword: '' } });
        console.log(`Erased from ${r.modifiedCount} account(s) on ${mongoose.connection.host}.`);
    } else {
        console.log(`${await users.countDocuments(query)} account(s) on ${mongoose.connection.host} still hold it. Re-run with --apply to erase.`);
    }
    await mongoose.disconnect();
})().catch(err => { console.error(err.message); process.exit(1); });
