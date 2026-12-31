'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// The header's one way out, the X (js/app.js setHead), and Escape (back()): the lines themselves, cut out of the file and run on stubs
const app = readFileSync(__dirname + '/../js/app.js', 'utf8');
const line = s => { const l = app.split('\n').filter(q => q.startsWith('  ' + s)); assert.equal(l.length, 1, s); return l[0]; };
const CODE = [line('const level ='), line('const SESSION ='), line('function back()')].join('\n');
const at = { main: { region: 'all' }, city: { region: 'sf' }, place: { region: 'sf', hood: 'Mission' }, section: { region: 'sf', hood: 'Mission', sub: 'Northeast Mission' }, spot: { region: 'sf', hood: 'Mission', sub: 'Northeast Mission', spot: 'a' }, road: { region: 'sf', road: 'r' } };
// here: the screen showing; from: the screen its history entry was opened from (none: a deep link); o.view: a list or a page over it; o.other: the entry is another page load's
function tap(here, from, o = {}) {
  const went = [], history = { state: null }, state = { loc: at[here], view: o.view || null };
  const T = vm.runInNewContext(`(function (history, state, up, dismiss, backing) { ${CODE}\n return { back, SESSION }; })`, { Math })(history, state, () => went.push('up'), t => went.push(t === true ? 'back' : 'swipe'), o.backing || null);
  if (o.entry !== false) history.state = { loc: at[here], s: o.other ? 'another load' : T.SESSION, n: o.n ?? 1, from: typeof from === 'string' ? at[from] : from };
  T.back(); if (o.backing) return went.length; assert.equal(went.length, 1); return went[0];
}

test('Escape on a screen opened from one above it goes back to that screen, not up one level at a time', () => {
  assert.equal(tap('spot', 'main'), 'back', 'a spot opened from the Bookmarked list on the first screen');
  assert.equal(tap('spot', 'city'), 'back'); assert.equal(tap('spot', 'place'), 'back'); assert.equal(tap('spot', 'section'), 'back'); assert.equal(tap('road', 'main'), 'back');
  assert.equal(tap('section', 'main'), 'back'); assert.equal(tap('place', 'main'), 'back'); assert.equal(tap('city', 'main'), 'back');
});

test('it goes one level up where the screen it was opened from is beside or below it, or is not known', () => {
  assert.equal(tap('place', 'place'), 'up', 'the place next door'); assert.equal(tap('place', 'spot'), 'up', 'a step up from a spot by its path'); assert.equal(tap('city', 'spot'), 'up', 'the X, then Escape'); assert.equal(tap('spot', 'spot'), 'up'); assert.equal(tap('spot', 'road'), 'up');
  assert.equal(tap('spot', undefined), 'up', 'a deep link'); assert.equal(tap('spot', null), 'up'); assert.equal(tap('spot', 'main', { entry: false }), 'up', 'no history entry of ours');
  assert.equal(tap('spot', 'main', { n: 0 }), 'up', 'nothing of ours behind it'); assert.equal(tap('spot', 'main', { other: true }), 'up', 'an entry left by another page load');
  assert.equal(tap('spot', 7), 'up', 'a from that is no screen');
});

test('a second press while the step back is on its way does nothing; one that was never answered, or came late, does not block', () => {
  assert.equal(tap('spot', 'main', { backing: { late: false, at: Date.now() } }), 0); assert.equal(tap('spot', 'main', { backing: { late: false, at: Date.now() - 5000 } }), 1); assert.equal(tap('spot', 'main', { backing: { late: true, at: Date.now() } }), 1);
  assert.match(app, /b = backing = \{ late: false, at: Date\.now\(\) \}; history\.back\(\);/);
});

test('a list or a page over a screen closes as before', () => { for (const view of ['spots', 'hoods', 'pick', 'stamp']) assert.equal(tap('spot', 'main', { view }), 'up', view); });

test('the app writes the screen an entry was opened from, keeps it through a change in place, and Escape asks for it', () => {
  assert.match(app, /history\.replaceState\(\{ loc: next, s: SESSION, n, from: h && h\.s === SESSION \? h\.from : undefined \}, '', url\); else history\.pushState\(\{ loc: next, s: SESSION, n: n \+ 1, from: prev \}, '', url\);/);
  assert.match(app, /if \(e\.key === 'Escape'\) \{ if \(state\.view \|\| level\(state\.loc\) > 0\) back\(\); \}/);
  assert.match(app, /function dismiss\(tap\) \{/); assert.match(app, /else if \(!tap\) sheet\.set\('half', \{ quiet: true \}\);/, 'a key leaves the sheet where it is');
});

// the header: o as a screen passes it to setHead; x: whether the screen is below the first screen of the map in play (showX())
const SHUT = app.split('\n').filter(q => q.startsWith('    const shut =')); assert.equal(SHUT.length, 1);
const shut = (o, x) => { const way = { toFirst() {}, back() {} }; const r = vm.runInNewContext(`(function (o, showX, toFirst, back, esc) { ${SHUT[0]}\n return shut; })`)(o, () => x, way.toFirst, way.back, t => t); return r && [r.id, r.label, r.run === o.onBack ? 'its own' : r.run === way.toFirst ? 'first screen' : r.run === way.back ? 'back' : '?']; };

test('the header has no back arrow: one X, which closes a screen that says how, and else goes to the first screen', () => {
  const mine = () => {};
  assert.deepEqual(shut({}, true), ['home', 'Back to the map', 'first screen'], 'a place, a spot, a road');
  assert.deepEqual(shut({ onBack: mine }, true), ['shut', 'Close', 'its own'], 'a list, Settings, a page opened from another');
  assert.deepEqual(shut({ onBack: mine }, false), ['shut', 'Close', 'its own'], 'the log form, a pin drop, the quiz: an X where there was only the arrow');
  assert.deepEqual(shut({ onBack: mine, x: 'Cancel' }, false), ['shut-word', 'Cancel', 'its own'], 'search: a word, beside the field that has its own X'); assert.equal(app.split("onBack: searchOut, x: 'Cancel' }").length, 4);
  assert.deepEqual(shut({ back: true }, false), ['shut', 'Back', 'back'], "an away map's first screen");
  assert.equal(shut({ back: false }, false), null, 'the first screen'); assert.equal(shut({ x: false, onBack: mine }, true), null, 'a screen with its way out in words');
  assert.doesNotMatch(app, /class="up"|querySelector\('\.up'\)|ICON\.back/); assert.doesNotMatch(readFileSync(__dirname + '/../css/app.css', 'utf8'), /\.head(\.first)? \.up\b/);
  assert.match(app, /tools: \(o\.tools \|\| \[\]\)\.concat\(shut \? \[Object\.assign\(\{ icon: ICON\.x \}, shut\)\] : \[\]\)/);
  const lk = readFileSync(__dirname + '/../js/lookback.js', 'utf8'); // a screen opened from the timeline: its X goes back to the timeline, and the second tap of a double tap, which lands on the timeline's own X, is swallowed with it
  assert.match(lk, /e\.target\.closest\('#head \[data-tool="home"\], #head \[data-tool="shut"\]'\)/); assert.match(lk, /if \(!wait && !\(t\.dataset\.tool === 'home' && onFrom\(\)\)\) return;/);
  assert.match(readFileSync(__dirname + '/../js/pick.js', 'utf8'), /pick: true, from: A\.state\.loc \}/, "the pick card's own entry lies over the same screen, not over the one that screen was opened from");
});
