// The isolated server with Cloudinary replaced: any photo "uploads" to a local icon.
const multer = require('multer'); const path = require('path');
const id = require.resolve('../config/cloudinary'); const real = require(id);
const mem = () => { const m = multer({ storage: multer.memoryStorage() }); return { single: (f) => (req, res, next) => m.single(f)(req, res, (e) => { if (req.file) { req.file.path = 'http://localhost:8098/icon-192.png'; req.file.filename = 'local'; } next(e); }) }; };
require.cache[id].exports = { ...real, upload: mem(), uploadVideo: mem() };
process.chdir(path.join(__dirname, '..')); require('../index.js');
