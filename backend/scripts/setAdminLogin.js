/**
 * Change the login (email + password) of an admin account.
 *
 * Run it yourself, from the backend folder:
 *   node scripts/setAdminLogin.js
 *
 * It uses MONGODB_URI from backend/.env, so it changes whichever database
 * that points at. It asks for everything; the password is typed hidden,
 * is never printed, and is stored only as a bcrypt hash (User's pre-save hook).
 */
const readline = require('readline');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('../models/User');

dotenv.config();

const ADMIN_ROLES = ['superadmin', 'admin', 'supervisor'];
const COMMON = ['password', 'password1', 'password123', '12345678', '123456789', 'admin123', 'admin@123', 'qwerty123'];

// One reader for every question, so piped or pasted answers are not lost.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
const queued = [];
const waiting = [];
rl.on('line', (line) => (waiting.length ? waiting.shift()(line) : queued.push(line)));
let hideTyping = false;
rl._writeToOutput = function (s) {
  if (!hideTyping || /[\r\n]/.test(s)) return rl.output.write(s);
  rl.output.write('*'.repeat(s.length)); // typed password shows only as stars
};
const ask = (question, { hidden = false } = {}) => new Promise((resolve) => {
  process.stdout.write(question);
  hideTyping = hidden && !!process.stdin.isTTY;
  const done = (answer) => { hideTyping = false; resolve(String(answer).trim()); };
  queued.length ? done(queued.shift()) : waiting.push(done);
});

(async () => {
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set in backend/.env');
    const host = (uri.match(/@([^/?]+)/) || [])[1] || uri.replace(/\/\/.*/, '//...');
    console.log(`\nDatabase host: ${host}`);
    if ((await ask('Type "yes" to continue on this database: ')).toLowerCase() !== 'yes') return console.log('Stopped. Nothing changed.');

    await mongoose.connect(uri);

    const current = (await ask('Current email of the admin to change (blank = first superadmin): ')).toLowerCase();
    const admin = current
      ? await User.findOne({ email: current, role: { $in: ADMIN_ROLES } })
      : await User.findOne({ role: 'superadmin' }).sort({ createdAt: 1 });
    if (!admin) throw new Error('No admin account found for that email.');
    console.log(`Found: ${admin.name || '(no name)'} <${admin.email}> role=${admin.role}`);

    const email = ((await ask(`New login email (blank = keep ${admin.email}): `)) || admin.email).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('That is not a valid email.');
    if (email !== admin.email) {
      const taken = await User.findOne({ email, _id: { $ne: admin._id } });
      if (taken) throw new Error(`${email} already belongs to another account (${taken.role}).`);
    }

    const password = await ask('New password (hidden): ', { hidden: true });
    if (password.length < 8) throw new Error('Password must be at least 8 characters.');
    if (password !== await ask('Type it again: ', { hidden: true })) throw new Error('The two passwords do not match.');
    if (COMMON.includes(password.toLowerCase()) || password.toLowerCase().includes(email.split('@')[0])) {
      console.log('\nWARNING: this password is one of the first that attackers try against a public admin login.');
      if ((await ask('Type "use weak password" to keep it anyway: ')) !== 'use weak password') return console.log('Stopped. Nothing changed.');
    }

    admin.email = email;
    admin.password = password; // hashed by the User pre-save hook
    await admin.save();
    console.log(`\nDone. ${admin.role} login is now ${email}. Sign in on the admin panel to confirm.`);
  } catch (err) {
    console.error(`\nNot changed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  }
})();
