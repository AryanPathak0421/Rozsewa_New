// Puts the sample partner live on Insta Work near the sample customer.
const L = require('./lib'); const u = require('./ui.json');
(async () => { await L.connect();
  const t = { token: u.ravi.token };
  console.log((await L.http('PATCH', '/insta/provider/toggle', { ...t, body: { enabled: true } })).code, (await L.http('POST', '/insta/provider/ping', { ...t, body: { latitude: 22.7196, longitude: 75.8577, lat: 22.7196, lng: 75.8577 } })).code);
  process.exit(0); })();
