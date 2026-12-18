/**
 * Customer request: Bazaar / Insta Work / Refer & Earn / Sell Scrap were
 * four separate full-width cards stacked one after another (four scrolls of
 * near-identical banners). Wanted as a 2x2 grid — 2 in one row, the other 2
 * in the row below.
 *
 * Follow-up: the first grid pass used a tall vertical tile (icon on top,
 * title below) with `truncate`, which clipped every title at real mobile
 * widths ("RozSew...", "Refer & E..."). Redesigned as a compact horizontal
 * tile (icon left, text right, no truncate, smaller type) so the full label
 * always shows.
 *
 * Follow-up (admin Home Tiles Media): the four tiles are now one list
 * (quickTiles) rendered by one template, so a tile can show admin media.
 * These checks read that list and template; the rules are unchanged.
 *
 * Follow-up ("isse 4 horizontal section banao and waha pr auto slider
 * lagao"): the four tiles are now one horizontal row that slides on its own
 * (QuickTilesSlider), not a 2x2 grid. The grid-only checks became slider
 * checks; the rest are unchanged.
 *
 *   node scripts/homeQuickLinksGridCheck.js
 */
const assert = require('assert');
const path = require('path');
const fs = require('fs');

const feRead = (rel) => fs.readFileSync(
    path.join(__dirname, '..', '..', 'frontend', 'src', rel.split('/').join(path.sep)), 'utf8');

let passed = 0;
const check = (label, fn) => { fn(); passed += 1; console.log(`  ok  ${label}`); };

const page = feRead('modules/user/pages/Index.jsx');
const tilesAt = page.indexOf('const quickTiles = [');
const gridAt = page.indexOf('const quickLinksGrid = (');
const tiles = page.slice(tilesAt, gridAt);
const grid = page.slice(gridAt, gridAt + 3000);
const slider = feRead('modules/user/components/QuickTilesSlider.jsx');

console.log('\nThe four promo cards are one horizontal auto-sliding row, not four stacked full-width sections');

check('quickLinksGrid is one horizontal slider, defined once, with all four tiles', () => {
    assert.ok(tilesAt !== -1 && gridAt !== -1 && tilesAt < gridAt);
    assert.ok(/<QuickTilesSlider tiles=\{quickTiles\}/.test(grid), 'the home renders the slider from the one tile list');
    assert.ok(/flex snap-x snap-mandatory[^"]*overflow-x-auto/.test(slider), 'one horizontal, snapping row');
    assert.ok(/setInterval\(/.test(slider) && /pausedUntil/.test(slider), 'it advances on its own and pauses after a swipe');
    for (const label of ['RozSewa Bazaar', 'Insta Work', 'Refer & Earn', 'Sell Scrap']) {
        assert.ok(tiles.includes(label), `${label} must still be one of the four tiles`);
    }
    assert.ok(/tiles\.map\(/.test(slider), 'every tile comes from the one list');
});

check('it replaces the old four separate full-width sections, in both mode branches', () => {
    const matches = page.match(/\{quickLinksGrid\}/g) || [];
    assert.strictEqual(matches.length, 2, 'one per mode branch (Local Expert and Sewak)');
    assert.ok(!/Bazaar Promo Section/.test(page), 'the old standalone Bazaar section is gone, not just visually replaced');
    assert.ok(!page.includes('Got scrap to sell?'), 'the old standalone Sell Scrap CTA copy is gone too');
});

check('Insta Work drops out of the grid (not an empty slot) when disabled for the city', () => {
    assert.ok(/instaEnabled && \{ key: "insta"/.test(tiles), 'only listed when instaEnabled');
    assert.ok(/\]\.filter\(Boolean\)/.test(tiles), 'and a switched-off entry leaves no gap');
});

check('tile titles are never clipped with an ellipsis at real card widths', () => {
    assert.ok(!/text-\[13px\] leading-tight truncate/.test(slider),
        'this was the exact class combination that clipped "RozSewa Bazaar" down to "RozSew..."');
    const titles = slider.match(/<h3 className="[^"]*">\{title\}<\/h3>/g) || [];
    assert.ok(titles.length >= 1, 'the tile title is rendered');
    for (const cls of titles) assert.ok(!cls.includes('truncate'), `a tile title must not clip: ${cls}`);
});

check('the icon aligns to the top of the text block, consistently, whether the title wraps to one or two lines', () => {
    const row = slider.match(/className="flex items-(start|center) gap-(2\.5|3)"/);
    assert.ok(row, 'the icon + text row is present');
    assert.ok(row[0].includes('items-start'), `the tile row must use items-start, not items-center: ${row[0]}`);
});

console.log(`\n${passed} home-quick-links-grid checks passed.\n`);
