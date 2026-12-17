// Runs the sample Insta Work job up to payment ("work"), or pays it ("pay").
const L = require('./lib'); const u = require('./ui.json');
(async () => { await L.connect(); const J = L.M('InstaJob'); const j = () => J.findOne({}).sort({ createdAt: -1 }).lean();
  const r = { token: u.ravi.token }, c = { token: u.customer.token }; const p = async (m, x, o, b) => { const a = await L.http(m, `/insta/${x}`, { ...o, body: b || {} }); console.log(x.split('/').pop(), a.code, a.code > 299 ? a.body.message : ''); };
  let k = await j(); const P = `provider/jobs/${k._id}/`;
  if (process.argv[2] === 'work') {
    await L.http('PUT', `/admin/providers/${u.ravi.id}/status`, { token: u.admin.token, body: { status: 'verified' } });
    await p('PATCH', P + 'accept', r); await p('PATCH', P + 'on-the-way', r); await p('PATCH', P + 'arrived', r);
    k = await J.findById(k._id).select('+startOTP +startOtp').lean(); await p('PATCH', P + 'start', r, { otp: k.startOTP || k.startOtp });
    await p('PATCH', P + 'stop', r);
  } else { await p('PATCH', `jobs/${k._id}/confirm`, c); await p('PATCH', `jobs/${k._id}/pay`, c, { paymentMode: 'cash' }); }
  console.log((await j()).status); process.exit(0); })();
