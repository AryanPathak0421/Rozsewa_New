const mongoose = require('mongoose');

// Media (image, GIF or short video) the admin puts on the home page's quick
// tiles: RozSewa Bazaar, Insta Work, Refer & Earn and Sell Scrap. One
// document per tile; a tile with no media shows its plain icon card.
const HOME_TILE_KEYS = ['bazaar', 'insta', 'refer', 'scrap'];
const HOME_TILE_MEDIA = ['image', 'gif', 'video'];

const homeTileSchema = mongoose.Schema({
    key: { type: String, enum: HOME_TILE_KEYS, required: true, unique: true },
    mediaType: { type: String, enum: HOME_TILE_MEDIA, default: 'image' },
    mediaUrl: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });

const HomeTile = mongoose.model('HomeTile', homeTileSchema);
module.exports = HomeTile;
module.exports.HOME_TILE_KEYS = HOME_TILE_KEYS;
module.exports.HOME_TILE_MEDIA = HOME_TILE_MEDIA;
