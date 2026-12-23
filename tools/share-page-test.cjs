'use strict';
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const worker = import('../helper/share-helper.mjs').then(module => module.default);
const origin = 'https://share.example.test';
const example = { n: 'Crissy Field', a: 'Presidio · San Francisco', k: 'Park', p: '37.804,-122.466', r: 'presidio' };
const artRoot = 'https://deepak-or1.github.io/7x7/icons/';

async function send(path, method = 'GET') {
  return (await worker).fetch(new Request(origin + path, { method }));
}

function place(fields = example) {
  return '/place?' + new URLSearchParams(fields);
}

function mapLink(html, label) {
  const link = html.match(new RegExp('<a href="([^"]+)" rel="noreferrer">' + label + '</a>'));
  assert.ok(link, label + ' link');
  return new URL(link[1].replaceAll('&amp;', '&'));
}

test('renders the postcard and large-image metadata in the initial HTML', async () => {
  const response = await send(place());
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html; charset=utf-8$/);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(response.headers.get('cache-control'), 'no-store');

  const html = await response.text();
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<h1 id="place-name" dir="auto">Crissy Field<\/h1>/);
  assert.match(html, /<p class="area" dir="auto">Presidio · San Francisco<\/p>/);
  assert.match(html, /<p class="category">Park<\/p>/);
  assert.ok(html.includes('<meta property="og:site_name" content="Seven by Seven">'));
  assert.ok(html.includes('<meta property="og:title" content="Crissy Field · Presidio · San Francisco">'));
  assert.ok(html.includes('<meta property="og:image:width" content="1200">'));
  assert.ok(html.includes('<meta property="og:image:height" content="630">'));
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
  assert.ok(html.includes(`<meta property="og:image" content="${artRoot}share-presidio.jpg">`));
  assert.ok(html.includes(`<meta name="twitter:image" content="${artRoot}share-presidio.jpg">`));
  assert.ok(html.includes(`<img src="${artRoot}share-presidio.jpg" width="1200" height="630" alt="The Golden Gate Bridge from Crissy Field, framed by cypresses">`));
  assert.ok(html.includes(`<link rel="icon" href="${artRoot}icon-180.png">`));
  assert.doesNotMatch(html, /<script\b/i);
});

test('uses a public label for the catch-all category', async () => {
  const html = await (await send(place({ ...example, n: 'Castro Theatre', a: 'Castro/Upper Market · San Francisco', k: 'Other', p: '37.762,-122.435', r: 'castro-upper-market' }))).text();
  assert.match(html, /<p class="category">Local spot<\/p>/);
});

test('uses an Apple Maps label and the same coordinate pin in both maps', async () => {
  const html = await (await send(place())).text();
  const apple = mapLink(html, 'Apple Maps');
  assert.equal(apple.origin, 'https://maps.apple.com');
  assert.deepEqual(Object.fromEntries(apple.searchParams), { ll: example.p, q: example.n });
  const google = mapLink(html, 'Google Maps');
  assert.equal(google.origin + google.pathname, 'https://www.google.com/maps/search/');
  assert.deepEqual(Object.fromEntries(google.searchParams), { api: '1', query: example.p });
});

test('escapes reflected text and keeps the entire place name in the Apple Maps label', async () => {
  const n = `  A & B "Café" <script>alert(1)</script> O'Neil &ll=1,2  `;
  const a = `"><img src=x onerror=alert(1)>`;
  const response = await send(place({ ...example, n, a }));
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /A &amp; B &quot;Café&quot; &lt;script&gt;alert\(1\)&lt;\/script&gt; O&#39;Neil &amp;ll=1,2/);
  assert.match(html, /&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<script\b|<img src=x/);
  assert.deepEqual(Object.fromEntries(mapLink(html, 'Apple Maps').searchParams), { ll: example.p, q: n.trim() });
});

test('supports Vegas, omitted area, and Unicode code point limits', async () => {
  const { a, ...required } = example;
  const response = await send(place({ ...required, n: '𠮷'.repeat(120), p: '-90,180.00000', r: 'vegas' }));
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes(`<meta property="og:image" content="${artRoot}share-vegas.jpg">`));
  assert.ok(html.includes(`<img src="${artRoot}share-vegas.jpg" width="1200" height="630" alt="Las Vegas Strip skyline with an observation wheel">`));
  assert.doesNotMatch(html, /<p class="area"/);
  assert.equal((await send(place({ ...example, a: '𠮷'.repeat(100) }))).status, 200);
});

test('rejects malformed and unexpected share fields without reflecting them', async () => {
  for (const key of ['n', 'k', 'p', 'r']) {
    const fields = { ...example };
    delete fields[key];
    assert.equal((await send(place(fields))).status, 400, 'missing ' + key);
  }

  const malformed = [
    '/place',
    place() + '&n=duplicate',
    place() + '&%6E=duplicate',
    place() + '&note=<secret>',
    place() + '&a',
    place() + '&',
    place() + '&=value',
    place({ ...example, n: '   ' }),
    place({ ...example, n: 'A\u0000B' }),
    place({ ...example, n: '𠮷'.repeat(121) }),
    place({ ...example, a: '𠮷'.repeat(101) }),
    place({ ...example, k: 'Parks' }),
    place({ ...example, r: 'constructor' }),
    place({ ...example, r: 'boston' }),
    place().replace('Crissy+Field', '%E0%A4'),
    place().replace('Crissy+Field', '%FF'),
    place().replace('Crissy+Field', '%QQ'),
  ];
  for (const p of ['37.804', '37.804,-122.466,0', '3e1,-122', '0x20,-122', 'NaN,0', '90.00001,0', '0,-180.00001', '37.804001,-122', '37,-122.466001', '37, -122', '37,-122\n']) {
    malformed.push(place({ ...example, p }));
  }
  for (const path of malformed) {
    const response = await send(path);
    assert.equal(response.status, 400, path);
    assert.equal(await response.text(), 'This place link is incomplete or invalid.');
  }
});

test('serves bodyless HEAD responses and limits paths and methods', async () => {
  const head = await send(place(), 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await head.text(), '');
  const invalid = await send('/place', 'HEAD');
  assert.equal(invalid.status, 400);
  assert.equal(await invalid.text(), '');

  for (const method of ['GET', 'HEAD']) {
    const health = await send('/health', method);
    assert.equal(health.status, 204);
    assert.equal(health.headers.get('access-control-allow-origin'), '*');
    assert.equal(await health.text(), '');
  }
  assert.equal((await send('/health?note=unexpected')).status, 400);

  for (const path of [place(), '/health']) {
    for (const method of ['POST', 'OPTIONS']) {
      const response = await send(path, method);
      assert.equal(response.status, 405);
      assert.equal(response.headers.get('allow'), 'GET, HEAD');
    }
  }
  assert.equal((await send('/')).status, 404);
});

test('uses the same illustration and alt text for each San Francisco neighborhood, region and fallback', async t => {
  const window = {};
  runInNewContext(readFileSync(join(__dirname, '../data/geo.js'), 'utf8'), { window });
  const neighborhoods = window.GEO.hoods.filter(hood => hood.region === 'sf');
  assert.ok(neighborhoods.length > 0);
  const cases = neighborhoods.map(({ name }) => ({
    ...example,
    n: name,
    a: 'San Francisco',
    r: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  }));
  cases.push({ ...example, n: 'Lake Merritt', a: 'Oakland', p: '37.8046,-122.2562', r: 'east' });
  cases.push({ ...example, n: 'Sausalito Ferry Landing', a: 'Sausalito', p: '37.8563,-122.4783', r: 'marin' });
  cases.push({ ...example, n: 'Coastside Trail', a: 'Half Moon Bay', p: '37.471,-122.4465', r: 'penin' });
  cases.push({ ...example, n: 'Municipal Rose Garden', a: 'San Jose', p: '37.3318,-121.9282', r: 'south' });
  cases.push({ ...example, n: 'Oxbow Public Market', a: 'Napa', p: '38.3015,-122.283', r: 'north' });
  cases.push({ ...example, n: 'Bay crossing', a: '', p: '37.801,-122.345', r: 'bay' });
  cases.push({ ...example, n: 'High Roller', a: 'Las Vegas', p: '36.117,-115.169', r: 'vegas' });
  assert.equal(new Set(cases.map(({ r }) => r)).size, cases.length, 'unique illustration identifiers');

  for (const fields of cases) {
    await t.test(fields.r, async () => {
      const response = await send(place(fields));
      assert.equal(response.status, 200);
      const html = await response.text();
      const image = `share-${fields.r}.jpg`;
      const url = artRoot + image;
      assert.ok(existsSync(join(__dirname, '../icons', image)), `missing ${image}`);
      assert.ok(html.includes(`<meta property="og:image" content="${url}">`));
      assert.ok(html.includes(`<meta property="og:image:width" content="1200">`));
      assert.ok(html.includes(`<meta property="og:image:height" content="630">`));
      assert.ok(html.includes(`<meta name="twitter:image" content="${url}">`));
      const alt = html.match(/<meta property="og:image:alt" content="([^"]+)">/)?.[1];
      assert.ok(alt?.trim(), 'Open Graph image alt text');
      assert.ok(html.includes(`<meta name="twitter:image:alt" content="${alt}">`));
      assert.ok(html.includes(`<img src="${url}" width="1200" height="630" alt="${alt}">`));
    });
  }
});

test('road links carry only public pin fields and open on the existing place page', async () => {
  const window = { SYNC_CONFIG: { shareURL: origin } };
  const script = readFileSync(join(__dirname, '../js/share.js'), 'utf8');
  runInNewContext(script.replace('{ open, icon }', '{ open, icon, linkFor }'), {
    window, SYNC_CONFIG: window.SYNC_CONFIG, fetch: async () => send('/health'), AbortController, setTimeout, clearTimeout, URLSearchParams
  });
  const road = { ...example, n: 'Example Road', k: 'Road', note: 'private', pins: {}, video: 'private' };
  const url = new URL(await window.SpotShare.linkFor(road));
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, '/place');
  assert.deepEqual(Object.fromEntries(url.searchParams), { ...example, n: road.n, k: 'Other' });
  const house = new URL(await window.SpotShare.linkFor({ ...example, k: 'House' })); // a house, like a road, is 'Other' on the public page
  assert.deepEqual(Object.fromEntries(house.searchParams), { ...example, k: 'Other' });
  assert.equal((await send(house.pathname + house.search)).status, 200);
  const response = await send(url.pathname + url.search);
  assert.equal(response.status, 200);
  assert.equal(mapLink(await response.text(), 'Apple Maps').searchParams.get('ll'), example.p);
  window.SYNC_CONFIG.shareURL = '';
  const fallback = new URL(await window.SpotShare.linkFor(road));
  assert.equal(fallback.origin, 'https://maps.apple.com');
  assert.deepEqual(Object.fromEntries(fallback.searchParams), { ll: example.p, q: road.n });
});
