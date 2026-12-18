const HomeTile = require('../models/HomeTile');
const { HOME_TILE_KEYS, HOME_TILE_MEDIA } = HomeTile;

const isHttpUrl = (s) => {
    try {
        const u = new URL(s);
        return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
        return false;
    }
};

const shape = (key, doc) => ({
    key,
    mediaType: doc?.mediaType || 'image',
    mediaUrl: doc?.mediaUrl || '',
    isActive: doc ? doc.isActive !== false : true,
    updatedAt: doc?.updatedAt || null,
});

// @desc    All four home tiles with their media (admin)
// @route   GET /api/admin/home-tiles
const getHomeTiles = async (req, res) => {
    try {
        const docs = await HomeTile.find({}).lean();
        res.json(HOME_TILE_KEYS.map((key) => shape(key, docs.find((d) => d.key === key))));
    } catch (error) {
        res.status(500).json({ message: 'Could not load home tiles' });
    }
};

// @desc    Set or clear one tile's media (admin)
// @route   PUT /api/admin/home-tiles/:key
const updateHomeTile = async (req, res) => {
    try {
        const { key } = req.params;
        if (!HOME_TILE_KEYS.includes(key)) return res.status(404).json({ message: 'Unknown tile' });

        const { mediaType, mediaUrl, isActive } = req.body || {};
        const set = {};
        if (mediaType !== undefined) {
            if (!HOME_TILE_MEDIA.includes(mediaType)) return res.status(400).json({ message: 'Media type must be image, gif or video' });
            set.mediaType = mediaType;
        }
        if (mediaUrl !== undefined) {
            const url = String(mediaUrl || '').trim();
            if (url && !isHttpUrl(url)) return res.status(400).json({ message: 'Media link must start with http:// or https://' });
            set.mediaUrl = url;
        }
        if (isActive !== undefined) set.isActive = Boolean(isActive);

        const doc = await HomeTile.findOneAndUpdate(
            { key },
            { $set: set, $setOnInsert: { key } },
            { new: true, upsert: true, runValidators: true }
        ).lean();
        res.json(shape(key, doc));
    } catch (error) {
        res.status(500).json({ message: 'Could not save the tile' });
    }
};

// @desc    Upload an image, GIF or short video for a tile (admin)
// @route   POST /api/admin/home-tiles/upload   (multipart field "media")
const uploadHomeTileMedia = async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: 'No file provided' });
        const mime = req.file.mimetype || '';
        const mediaType = mime === 'image/gif' ? 'gif' : mime.startsWith('video/') ? 'video' : 'image';

        const { cloudinary } = require('../config/cloudinary');
        const result = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                { folder: 'rojsewa/home-tiles', resource_type: mediaType === 'video' ? 'video' : 'image' },
                (error, out) => (error ? reject(error) : resolve(out))
            );
            stream.end(req.file.buffer);
        });
        res.json({ url: result.secure_url, mediaType });
    } catch (error) {
        res.status(500).json({ message: error.message || 'Upload failed' });
    }
};

// @desc    Media for the home tiles that are switched on (public)
// @route   GET /api/public/home-tiles
const getPublicHomeTiles = async (req, res) => {
    try {
        const docs = await HomeTile.find({ isActive: true, mediaUrl: { $nin: [null, ''] } }).lean();
        const tiles = {};
        for (const d of docs) tiles[d.key] = { mediaType: d.mediaType, mediaUrl: d.mediaUrl };
        res.json({ tiles });
    } catch (error) {
        res.status(500).json({ message: 'Could not load home tiles' });
    }
};

module.exports = { getHomeTiles, updateHomeTile, uploadHomeTileMedia, getPublicHomeTiles };
