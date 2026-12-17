// Lifts the sample partner's suspension directly: the sample has no documents to approve.
const L = require('./lib'); const u = require('./ui.json');
(async () => { await L.connect(); await L.M('Provider').updateOne({ _id: u.ravi.id }, { status: 'verified', isOnline: true }); process.exit(0); })();
