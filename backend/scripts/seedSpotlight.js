/**
 * Adds the two starter cards of the "In the spotlight" row on the customer
 * home. They are ordinary banners, so after this they are edited, paused or
 * deleted in Admin -> Spotlight.
 *
 * Run it yourself, from the backend folder:
 *   node scripts/seedSpotlight.js
 *
 * It uses MONGODB_URI from backend/.env, shows which database that is and
 * asks before writing. It only adds: a card whose headline is already in the
 * spotlight is left exactly as it is, so running it twice is safe.
 */
const readline = require('readline');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Banner = require('../models/Banner');

dotenv.config();

const CARDS = [
    {
        title: 'Your well earned break',
        description: 'Spa for women',
        imageUrl: 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800&q=70&auto=format&fit=crop',
        ctaText: 'Book now',
        ctaLink: '/shops',
        priority: 2
    },
    {
        title: 'Sparkling clean homes',
        description: 'Deep cleaning',
        imageUrl: 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=800&q=70&auto=format&fit=crop',
        ctaText: 'Book now',
        ctaLink: '/shops',
        priority: 1
    }
];

const ask = (question) => new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    let answer = '';
    rl.question(question, (a) => { answer = a; rl.close(); });
    rl.on('close', () => resolve(answer.trim().toLowerCase()));
});

(async () => {
    try {
        const uri = process.env.MONGODB_URI;
        if (!uri) throw new Error('MONGODB_URI is not set in backend/.env');
        await mongoose.connect(uri);
        // Host and name only: the address itself holds the password.
        console.log(`\nDatabase: ${mongoose.connection.host} / ${mongoose.connection.name}`);

        const missing = [];
        for (const card of CARDS) {
            const there = await Banner.exists({ placement: 'spotlight', title: card.title });
            console.log(`  ${there ? 'already there' : 'to add       '}  ${card.description} - ${card.title}`);
            if (!there) missing.push(card);
        }
        if (!missing.length) return console.log('\nNothing to add.');

        if (await ask(`\nType "yes" to add ${missing.length} to this database: `) !== 'yes') {
            return console.log('Stopped. Nothing changed.');
        }
        await Banner.create(missing.map((card) => ({ ...card, placement: 'spotlight', active: true })), { ordered: true });
        console.log(`\nDone. Added ${missing.length}. They show on the home page now; manage them in Admin -> Spotlight.`);
    } catch (err) {
        console.error(`\nNot finished: ${err.message}`);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect().catch(() => {});
    }
})();
