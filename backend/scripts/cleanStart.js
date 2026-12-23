/**
 * Clean start: removes customers, partners, bookings, money records and the
 * rest of the day-to-day data, and keeps categories, subcategories, services,
 * admin logins and the app's settings.
 *
 * Run it yourself, from the backend folder, with the backend stopped:
 *
 *   node scripts/cleanStart.js                      only shows what would go
 *   node scripts/cleanStart.js --delete             backs up, asks, deletes
 *   node scripts/cleanStart.js --restore <folder>   puts a backup back
 *
 * It uses MONGODB_URI from backend/.env. Nothing is deleted until the whole
 * database has been saved and the saved files have been read back and counted.
 * The backup goes to <home>/rozsewa-backups, outside the project, because it
 * holds customers' personal details and this repository is public.
 *
 * A collection this script does not know is never deleted, only reported.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const mongoose = require('mongoose');
const { EJSON } = require('bson');
require('dotenv').config();

const ADMIN_ROLES = ['admin', 'superadmin'];

// The catalogue: always kept.
const CATALOGUE = ['categories', 'subcategories', 'services'];

// What an admin set up. Without these the app has no plans, commission rules,
// zones or home page, so they are kept too.
const SETTINGS = [
    'settings', 'zones', 'subscriptionplans', 'partnerprograms', 'partnerpolicies', 'commissionslabs',
    'bannerplans', 'bazaarcategories', 'bazaarchattemplates', 'benefitpolicies', 'faqs', 'guides',
    'hometiles', 'banners', 'coupons', 'promotions', 'serviceoffers', 'instaservices', 'kitcombos',
    'starterkititems', 'kitpaymentconfigs', 'leadforms', 'trainingcenters', 'translationcaches'
];

// People and what they did: emptied. (users and services are handled apart.)
const DATA = [
    'providers', 'staffs', 'employees', 'trainers', 'trainingrecords', 'skillsessions', 'verifiedmobiles',
    'bookings', 'tips', 'messages', 'complaints', 'supporttickets', 'emergencyalerts', 'combos', 'offers',
    'leads', 'leadactivities', 'leaddisputes', 'leadunlocktransactions', 'sewakenquiries',
    'scraps', 'bazaarads', 'bazaaroffers', 'bazaarunlocktransactions', 'bazaarpiiviolations',
    'instajobs', 'providerbanners', 'providersubscriptions', 'benefitrequests', 'appfeedbacks',
    'wallets', 'transactions', 'withdrawals', 'paymentorders', 'paymentaudits', 'financialledgers',
    'commissionlogs', 'sewakincentivelogs', 'welfarefundcontributions',
    'coinwallets', 'coinlots', 'coinledgers', 'coinredemptions',
    'kitorders', 'kitdues', 'kitstockledgers',
    'notifications', 'notificationlogs', 'broadcasts', 'auditlogs', 'loginlogs',
    'otps', 'authhandoffs', 'requestlocks', 'servicerequests', 'kycchecks'
];

const args = process.argv.slice(2);
const rl = readline.createInterface({ input: process.stdin, terminal: false });
const typed = [];
const waiting = [];
let ended = false;
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : typed.push(l)));
rl.on('close', () => { ended = true; waiting.splice(0).forEach((f) => f('')); });
const ask = (q) => new Promise((resolve) => {
    process.stdout.write(q);
    const done = (a) => resolve(String(a).trim());
    if (typed.length) done(typed.shift());
    else if (ended) done('');
    else waiting.push(done);
});
const rupees = (n) => `Rs ${Math.round(n || 0).toLocaleString('en-IN')}`;

const backUp = async (db, names, dir) => {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const name of names) {
        const file = path.join(dir, `${name}.jsonl.gz`);
        const gz = zlib.createGzip();
        const out = fs.createWriteStream(file, { mode: 0o600 });
        const written = new Promise((res, rej) => { out.on('finish', res); out.on('error', rej); gz.on('error', rej); });
        gz.pipe(out);
        let count = 0;
        for await (const doc of db.collection(name).find()) {
            count += 1;
            if (!gz.write(`${EJSON.stringify(doc, { relaxed: false })}\n`)) await new Promise((r) => gz.once('drain', r));
        }
        gz.end();
        await written;
        const saved = await readBackup(file, () => {});
        if (saved !== count) throw new Error(`the backup of ${name} has ${saved} of ${count} records`);
    }
};

const readBackup = async (file, onDoc) => {
    let n = 0;
    const lines = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
    for await (const line of lines) {
        if (!line) continue;
        n += 1;
        await onDoc(EJSON.parse(line, { relaxed: false }));
    }
    return n;
};

const restore = async (db, dir) => {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl.gz'));
    if (!files.length) throw new Error(`no backup files in ${dir}`);
    console.log(`\nThis puts back every record of ${files.length} collections that is missing now. Records that exist are left alone.`);
    if (await ask(`Type the database name (${db.databaseName}) to go ahead: `) !== db.databaseName) return console.log('\nStopped. Nothing changed.');
    let added = 0;
    for (const f of files) {
        const col = db.collection(f.replace('.jsonl.gz', ''));
        let batch = [];
        const flush = async () => {
            if (!batch.length) return;
            // Plain inserts keep each record exactly as saved; one that is still
            // there is refused as a duplicate and stays as it is.
            try {
                added += (await col.insertMany(batch, { ordered: false })).insertedCount;
            } catch (err) {
                const errors = [].concat(err.writeErrors || []);
                if (!errors.length || errors.some((e) => e.code !== 11000)) throw err;
                added += err.result?.insertedCount ?? err.insertedCount ?? 0;
            }
            batch = [];
        };
        await readBackup(path.join(dir, f), async (d) => { batch.push(d); if (batch.length >= 500) await flush(); });
        await flush();
    }
    console.log(`\nDone. Put back ${added} records.`);
};

const main = async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set in backend/.env');
    await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
    const db = mongoose.connection.db;
    console.log(`\nDatabase: ${mongoose.connection.host} / ${db.databaseName}`);

    if (args[0] === '--restore') {
        if (!args[1]) throw new Error('say which backup folder to restore');
        return restore(db, args[1]);
    }
    if (args.length && args[0] !== '--delete') throw new Error(`unknown option ${args[0]}`);

    const present = (await db.listCollections({}, { nameOnly: true }).toArray())
        .filter((c) => c.type !== 'view' && !c.name.startsWith('system.')).map((c) => c.name).sort();
    const count = (name, q = {}) => (present.includes(name) ? db.collection(name).countDocuments(q) : 0);
    const notAdmin = { role: { $nin: ADMIN_ROLES } };
    const ownedByPartner = { providerId: { $exists: true, $ne: null } };

    const admins = present.includes('users')
        ? await db.collection('users').find({ role: { $in: ADMIN_ROLES } }).project({ name: 1, email: 1, role: 1 }).toArray() : [];
    if (!admins.length) throw new Error('no admin login found, so this would lock you out');

    console.log('\nKEPT');
    for (const name of CATALOGUE) console.log(`  ${String(await count(name)).padStart(7)}  ${name}`);
    for (const a of admins) console.log(`           admin login: ${a.name || '(no name)'} <${a.email || 'no email'}> ${a.role}`);
    const settingsHere = [];
    for (const name of SETTINGS) { const n = await count(name); if (n) settingsHere.push(`${name} ${n}`); }
    console.log(`           settings: ${settingsHere.join(', ') || 'none'}`);

    console.log('\nDELETED');
    let total = 0;
    const line = async (label, n) => { if (n) { total += n; console.log(`  ${String(n).padStart(7)}  ${label}`); } };
    await line('users who are not admins (customers, supervisors, employees...)', await count('users', notAdmin));
    for (const name of DATA) await line(name, await count(name));
    const partnerServices = await count('services', ownedByPartner);

    const unknown = present.filter((n) => ![...CATALOGUE, ...SETTINGS, ...DATA, 'users'].includes(n));
    if (unknown.length) console.log(`\nNOT KNOWN TO THIS SCRIPT, LEFT ALONE: ${unknown.join(', ')}`);

    // Things a person should think about before these records go.
    const sum = async (name, match, field) => (present.includes(name)
        ? ((await db.collection(name).aggregate([{ $match: match }, { $group: { _id: null, t: { $sum: `$${field}` } } }]).toArray())[0] || {}).t || 0 : 0);
    const warnings = [];
    const active = await count('bookings', { status: { $in: ['pending', 'confirmed', 'on_the_way', 'started'] } });
    if (active) warnings.push(`${active} bookings are still open`);
    const waitingOut = await count('withdrawals', { status: 'pending' });
    if (waitingOut) warnings.push(`${waitingOut} withdrawals (${rupees(await sum('withdrawals', { status: 'pending' }, 'amount'))}) are waiting to be paid`);
    const owed = await sum('wallets', { balance: { $gt: 0 } }, 'balance');
    if (owed) warnings.push(`people have ${rupees(owed)} in their wallets`);
    const paid = await count('paymentorders', { status: 'paid' });
    if (paid) warnings.push(`${paid} paid online orders are on record`);
    if (warnings.length) console.log(`\nCHECK FIRST: ${warnings.join('; ')}.\nIf any of these are real, settle them and keep the backup for your accounts.`);

    if (args[0] !== '--delete') {
        console.log(`\nThis was only a preview: ${total} records would be deleted.${partnerServices ? ` You would also be asked about ${partnerServices} services added by partners.` : ''}`);
        console.log('Nothing changed. To go ahead: node scripts/cleanStart.js --delete');
        return undefined;
    }
    if (!total && !partnerServices) return console.log('\nNothing to delete.');

    let dropPartnerServices = false;
    if (partnerServices) {
        console.log(`\n${partnerServices} of the services were added by partners who are about to be deleted. The rest are your own catalogue.`);
        dropPartnerServices = (await ask('Delete those partner services too? (yes/no): ')).toLowerCase() === 'yes';
    }

    const dir = path.join(os.homedir(), 'rozsewa-backups', `${db.databaseName}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    console.log(`\nSaving a full backup to ${dir} ...`);
    await backUp(db, present, dir);
    console.log('Backup saved and checked.');

    console.log(`\nThis cannot be undone except from that backup.`);
    if (await ask(`Type  DELETE ${db.databaseName}  to go ahead: `) !== `DELETE ${db.databaseName}`) {
        return console.log('\nStopped. Nothing was deleted.');
    }

    let gone = 0;
    for (const name of DATA) if (present.includes(name)) gone += (await db.collection(name).deleteMany({})).deletedCount;
    gone += (await db.collection('users').deleteMany(notAdmin)).deletedCount;
    if (dropPartnerServices) gone += (await db.collection('services').deleteMany(ownedByPartner)).deletedCount;

    console.log(`\nDone. Deleted ${gone} records.`);
    console.log(`Left: ${await count('categories')} categories, ${await count('subcategories')} subcategories, ${await count('services')} services, ${await count('users')} admin logins.`);
    console.log(`To undo: node scripts/cleanStart.js --restore "${dir}"`);
    return undefined;
};

main()
    .catch((err) => { console.error(`\nNot finished: ${err.message}`); process.exitCode = 1; })
    .finally(async () => { rl.close(); await mongoose.disconnect().catch(() => {}); });
