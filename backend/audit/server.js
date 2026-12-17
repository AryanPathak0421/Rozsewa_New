// The isolated server with Cloudinary replaced: any photo "uploads" to a local icon.
const multer = require('multer'); const path = require('path');
const id = require.resolve('../config/cloudinary'); const real = require(id);
const mem = () => { const m = multer({ storage: multer.memoryStorage() }); return { single: (f) => (req, res, next) => m.single(f)(req, res, (e) => { if (req.file) { req.file.path = 'http://localhost:8098/icon-192.png'; req.file.filename = 'local'; } next(e); }) }; };
require.cache[id].exports = { ...real, upload: mem(), uploadVideo: mem() };
// Every failed answer, with the page that asked, goes to AUDIT_HTTP for the page sweep.
if (process.env.AUDIT_HTTP) { const http = require('http'), fs = require('fs'); const emit = http.Server.prototype.emit; http.Server.prototype.emit = function (ev, req, res) { if (ev === 'request' && req.method !== 'OPTIONS') { const t = Date.now(); const url = req.url; const end = res.end; let body = ''; res.end = function (c) { if (res.statusCode >= 400 && c) body = String(c).slice(0, 160); return end.apply(this, arguments); }; res.on('finish', () => { if (res.statusCode >= 400 || Date.now() - t > 3000) fs.appendFileSync(process.env.AUDIT_HTTP, [res.statusCode, req.method, url.slice(0, 160), Date.now() - t + 'ms', body].join(' ') + '\n'); }); } return emit.apply(this, arguments); }; }
// SMS goes nowhere; the code is read from the scratch database.
const sms = require.resolve('../utils/smsService'); const realSms = require(sms); require.cache[sms].exports = { ...realSms, sendSMSOTP: async () => ({ success: true }) };
process.chdir(path.join(__dirname, '..')); require('../index.js');
