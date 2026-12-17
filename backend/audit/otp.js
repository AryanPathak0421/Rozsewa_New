// Prints the code the isolated app "sent" to a test number in the scratch database.
const L = require('./lib'); (async () => { await L.connect(); console.log((await L.M('OTP').findOne({ mobile: process.argv[2] }).lean())?.otp || 'none'); process.exit(0); })();
