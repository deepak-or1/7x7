'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const Roads = require('../js/roads.js');

const TJ = 'https://tiles.openfreemap.org/planet';
const tpl = TJ + '/fixture/{z}/{x}/{y}.pbf';
const N = 2 ** 14, E = 4096, X = N / 2, Y = N / 2, P = E / 2;
const pin = (x, y) => [360 * x / N - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI];
const seed = pin(X + P / E, Y + P / E);
const key = (x, y) => x + '/' + y;
const one = key(X, Y);

// The smallest Mapbox vector tile that exercises the production decoder.
function uint(n) {
  const out = [];
  while (n > 127) { out.push((n % 128) + 128); n = Math.floor(n / 128); }
  return [...out, n];
}
const zig = n => n < 0 ? -2 * n - 1 : 2 * n;
function field(id, value) {
  if (typeof value === 'number') return [...uint(id * 8), ...uint(value)];
  return [...uint(id * 8 + 2), ...uint(value.length), ...value];
}
function tile(roads) {
  const layer = [...field(1, Buffer.from('transportation_name')), ...field(5, E), ...field(15, 2)];
  for (const k of ['name', 'class', 'subclass']) layer.push(...field(3, Buffer.from(k)));
  roads.forEach(([name, points, cls = 'minor', subclass = ''], i) => {
    const vals = [name, cls, subclass];
    for (const val of vals) layer.push(...field(4, field(1, Buffer.from(val))));
    const tags = vals.flatMap((_, j) => [j, 3 * i + j]).flatMap(uint);
    const [first, ...rest] = points;
    const geo = [9, ...first.flatMap(n => uint(zig(n))), ...uint(rest.length * 8 + 2)];
    for (const [i, point] of rest.entries()) {
      geo.push(...point.flatMap((n, j) => uint(zig(n - points[i][j]))));
    }
    const line = [...field(2, tags), ...field(3, 2), ...field(4, geo)];
    layer.push(...field(2, line));
  });
  return Uint8Array.from(field(3, layer));
}
const across = y => [[P - 200, y], [P + 200, y]];
const down = x => [[x, P - 200], [x, P + 200]];
function fixture(tiles) {
  const calls = [];
  const fetch = async (url, init) => {
    assert.equal(init.method, 'GET');
    calls.push(url);
    if (url === TJ) return new Response(JSON.stringify({ tiles: [tpl] }));
    const route = new URL(url).pathname.match(/^\/planet\/fixture\/14\/(\d+\/\d+)\.pbf$/);
    assert.ok(route, url);
    const value = tiles[route[1]];
    if (typeof value === 'function') return value(init);
    return new Response(value || null, { status: value ? 200 : 404 });
  };
  return { calls, fetch };
}
const urls = coordinates => coordinates.map(k => tpl.replace('{z}/{x}/{y}', '14/' + k));

test('ranks the nearest three named roads at an intersection and deduplicates lanes', async () => {
  const mock = fixture({ [one]: tile([
    ['Market St.', down(P + 12)],
    ['Market Street', down(P + 3)],
    ['Sixth Street', across(P)],
    ['Mason Lane', across(P + 40), 'service'],
    ['Howard Street', across(P + 46)],
    ['Named Footway', across(P), 'path', 'footway'],
    ['', down(P)],
  ]) });
  const found = await Roads.nearby(...seed, mock);
  assert.deepEqual(found.map(r => r.name), ['Sixth Street', 'Market Street', 'Mason Lane']);
  assert.deepEqual(found.map(r => [r.lon, r.lat]), [seed, seed, seed]);
  assert.ok(found[0].d < 0.000001);
  assert.ok(found[1].d > 1.7 && found[1].d < 1.9);
  assert.ok(found[2].d > 23 && found[2].d < 25);
  assert.deepEqual(mock.calls, [TJ, ...urls([one])]);
});

test('applies the 30 metre cutoff and distinguishes an empty result from failure', async () => {
  const close = fixture({ [one]: tile([
    ['Barely In', across(P + 50)],
    ['Barely Out', across(P + 51)],
  ]) });
  assert.deepEqual((await Roads.nearby(...seed, close)).map(r => r.name), ['Barely In']);
  const far = fixture({ [one]: tile([['Too Far', down(P + 100)]]) });
  assert.deepEqual(await Roads.nearby(...seed, far), []);
  assert.deepEqual(await Roads.nearby(...seed, fixture({})), []);
  await assert.rejects(Roads.nearby(...seed, fixture({ [one]: () => new Response(null, { status: 503 }) })), { code: 'busy' });
  await assert.rejects(Roads.nearby(...seed, fixture({ [one]: Uint8Array.of(0) })), { code: 'bad' });
});

test('reads all intersecting tiles at a corner and along the antimeridian', async () => {
  const diagonal = key(X, Y), nearCorner = pin(X - 4 / E, Y - 4 / E);
  const mock = fixture({
    [diagonal]: tile([['Corner Avenue', [[5, 0], [5, 120]]]]),
    [key(X - 1, Y)]: tile([]),
    [key(X, Y - 1)]: tile([]),
    [key(X - 1, Y - 1)]: tile([]),
  });
  const [corner] = await Roads.nearby(...nearCorner, mock);
  assert.equal(corner.name, 'Corner Avenue');
  assert.ok(corner.d > 5 && corner.d < 7);
  assert.deepEqual(mock.calls.slice(1).sort(), urls([diagonal, key(X - 1, Y), key(X, Y - 1), key(X - 1, Y - 1)]).sort());

  const seam = fixture({
    [key(0, Y)]: tile([['Seam Road', down(10)]]),
    [key(N - 1, Y)]: tile([]),
  });
  const [wrapped] = await Roads.nearby(180, seed[1], seam);
  assert.equal(wrapped.name, 'Seam Road');
  assert.equal(wrapped.lon, 180);
  assert.ok(wrapped.d > 5 && wrapped.d < 7);
  assert.deepEqual(seam.calls.slice(1).sort(), urls([key(0, Y), key(N - 1, Y)]).sort());
});

test('aborts before a request and while an injected fetch is pending', async () => {
  const ac = new AbortController();
  let start;
  const started = new Promise(resolve => { start = resolve; });
  const mock = fixture({ [one]: init => { start(init.signal); return new Promise(() => {}); } });
  const result = Roads.nearby(...seed, { ...mock, signal: ac.signal });
  const request = await started;
  ac.abort();
  await assert.rejects(result, { code: 'stopped' });
  assert.equal(request.aborted, true);
  const before = mock.calls.length;
  await assert.rejects(Roads.nearby(...seed, { ...mock, signal: ac.signal }), { code: 'stopped' });
  assert.equal(mock.calls.length, before);
});

test('find still builds an ordinary road from the same tiles', async () => {
  const mock = fixture({ [one]: tile([['Market Street', down(P + 3)], ['Sixth Street', across(P)]]) });
  const { name } = (await Roads.nearby(...seed, mock))[1];
  const shape = await Roads.find(name, ...seed, { ...mock, source: 'tiles' });
  assert.equal(shape.name, 'Market Street');
  assert.equal(shape.lines.length, 1);
  assert.ok(shape.len > 230 && shape.len < 250);
  assert.ok(Roads.snap(shape, ...seed).d < 3);
  assert.deepEqual(mock.calls, [TJ, ...urls([one, one])]);
});

test('widens the radius when asked, up to 400 metres, and keeps the default at 30', async () => {
  const mock = () => fixture({ [one]: tile([
    ['Sixty Metres', across(P + 100)],
    ['One Eighty', across(P + 300)],
    ['Three Ninety', down(P + 650)],
    ['Four Twenty', down(P - 700)],
  ]) });
  assert.deepEqual(await Roads.nearby(...seed, mock()), []);
  assert.deepEqual((await Roads.nearby(...seed, { ...mock(), radius: 200 })).map(r => r.name), ['Sixty Metres', 'One Eighty']);
  assert.deepEqual((await Roads.nearby(...seed, { ...mock(), radius: 5000, limit: 8 })).map(r => r.name), ['Sixty Metres', 'One Eighty', 'Three Ninety']);
  assert.deepEqual(await Roads.nearby(...seed, { ...mock(), radius: -5 }), []);
});

test('returns up to the limit asked, between one and eight', async () => {
  const many = () => fixture({ [one]: tile(Array.from({ length: 10 }, (_, i) => ['Street ' + i, across(P + 2 * i)])) });
  assert.equal((await Roads.nearby(...seed, many())).length, 3);
  assert.deepEqual((await Roads.nearby(...seed, { ...many(), limit: 5 })).map(r => r.name), ['Street 0', 'Street 1', 'Street 2', 'Street 3', 'Street 4']);
  assert.equal((await Roads.nearby(...seed, { ...many(), limit: 20 })).length, 8);
  assert.equal((await Roads.nearby(...seed, { ...many(), limit: 0 })).length, 1);
});

test('gives the nearest point on each road as near, and keeps the pin as lon and lat', async () => {
  const mock = fixture({ [one]: tile([['Sixth Street', across(P)], ['Market Street', down(P + 30)]]) });
  const [sixth, market] = await Roads.nearby(...seed, mock);
  assert.deepEqual([market.lon, market.lat], seed);
  assert.ok(Math.abs(sixth.near[0] - seed[0]) < 1e-6 && Math.abs(sixth.near[1] - seed[1]) < 1e-6);
  assert.ok(market.near[0] > seed[0] && Math.abs(market.near[1] - seed[1]) < 1e-6);
  const gap = Roads.measure([seed, market.near])[1];
  assert.ok(market.d > 17 && market.d < 19 && Math.abs(gap - market.d) < 0.01);
});

// A tile whose lines carry route numbers: [name, points, { cls, subclass, ref, network, r1 }]
function routes(roads) {
  const ks = ['name', 'class', 'subclass', 'ref', 'network', 'route_1_network'], layer = [...field(1, Buffer.from('transportation_name')), ...field(5, E), ...field(15, 2)];
  for (const k of ks) layer.push(...field(3, Buffer.from(k)));
  let nv = 0;
  for (const [name, points, o = {}] of roads) {
    const vals = [name, o.cls || 'motorway', o.subclass, o.ref, o.network, o.r1], tags = [];
    vals.forEach((val, j) => { if (val === undefined) return; layer.push(...field(4, field(1, Buffer.from(val)))); tags.push(...uint(j), ...uint(nv++)); });
    const [first, ...rest] = points, geo = [9, ...first.flatMap(n => uint(zig(n))), ...uint(rest.length * 8 + 2)];
    for (const [i, point] of rest.entries()) geo.push(...point.flatMap((n, j) => uint(zig(n - points[i][j]))));
    layer.push(...field(2, [...field(2, tags), ...field(3, 2), ...field(4, geo)]));
  }
  return Uint8Array.from(field(3, layer));
}

test('nearby and find carry a numbered road\'s route, and nothing for a street without one', async () => {
  const mock = () => fixture({ [one]: routes([
    ['Junipero Serra Freeway', down(P + 3), { ref: '280', network: 'us-interstate', r1: 'US:I' }],
    ['Junipero Serra Freeway', down(P + 5), { ref: '12B', subclass: 'junction' }],
    ['Cabrillo Highway', across(P + 10), { ref: '1', network: 'us-state', r1: 'US:CA' }],
    ['Sixth Street', across(P), { cls: 'minor' }],
    ['Geary Boulevard', down(P + 7), { cls: 'primary' }], // its nearest piece has no number: none, though a farther piece has one
    ['Geary Boulevard', down(P + 9), { cls: 'primary', ref: '38', network: 'us-state', r1: 'US:CA' }],
  ]) });
  const found = await Roads.nearby(...seed, { ...mock(), limit: 8 });
  assert.deepEqual(found.map(r => [r.name, r.net, r.ref]), [['Sixth Street', undefined, undefined], ['Junipero Serra Freeway', 'I', '280'], ['Geary Boulevard', undefined, undefined], ['Cabrillo Highway', 'CA', '1']]);
  assert.ok(!('ref' in found[0]) && !('net' in found[0]));
  const shape = await Roads.find('Junipero Serra Freeway', ...seed, { ...mock(), source: 'tiles' });
  assert.deepEqual([shape.net, shape.ref], ['I', '280']);
  const plain = await Roads.find('Sixth Street', ...seed, { ...mock(), source: 'tiles' });
  assert.ok(!('ref' in plain) && !('net' in plain));
  const few = fixture({ [one]: routes([['Mission Street', [[P - 300, P], [P + 300, P]], { cls: 'minor' }], ['Mission Street', [[P + 300, P], [P + 400, P]], { cls: 'minor', ref: '101', network: 'us-highway' }]]) });
  const mission = await Roads.find('Mission Street', ...seed, { ...few, source: 'tiles' }); // numbered along a sixth of it: no route
  assert.ok(mission.len > 0 && !('ref' in mission));
  // pieces with different numbers still join end to end; the road takes a number carried along at least half of the kept shape
  const half = (a, b) => fixture({ [one]: routes([['Bay Road', [[P - 300, P], [P, P]], { cls: 'primary', ref: '84', network: 'us-state', r1: 'US:CA' }], ['Bay Road', [[P, P], [P + b, P]], { cls: 'primary' }]].slice(0, a)) });
  const most = await Roads.find('Bay Road', ...seed, { ...half(2, 250), source: 'tiles' }), less = await Roads.find('Bay Road', ...seed, { ...half(2, 350), source: 'tiles' });
  assert.deepEqual([most.net, most.ref, most.lines.length], ['CA', '84', 1]);
  assert.ok(!('ref' in less) && less.lines.length === 1);
  // a divided road: the far carriageway (two pieces, the numbered one a little over half) outweighs the near one only once its pieces are
  // joined, and is the shape kept; so the road is numbered though the near carriageway, nearer the seed, has no number
  const divided = fixture({ [one]: routes([
    ['Park Way', [[P - 300, P + 20], [P - 280, P], [P + 280, P], [P + 300, P + 20]], { cls: 'primary' }],
    ['Park Way', [[P - 350, P + 20], [P - 300, P + 20], [P + 10, P + 20]], { cls: 'primary', ref: '101', network: 'us-highway' }],
    ['Park Way', [[P + 10, P + 20], [P + 300, P + 20], [P + 350, P + 20]], { cls: 'primary' }],
  ]) });
  const park = await Roads.find('Park Way', ...seed, { ...divided, source: 'tiles' });
  assert.ok(park.len > 400, String(park.len)); // the far carriageway (about 420 m; the near one is about 370 m)
  assert.deepEqual([park.net, park.ref], ['US', '101']);
});

test('refAt finds the route of the named road near a point, and refuses junctions and dirty numbers', async () => {
  const mock = () => fixture({ [one]: routes([
    ['James Lick Freeway', down(P + 20), { ref: '101', network: 'us-highway', r1: 'US:US' }],
    ['Skyline Boulevard', across(P - 20), { cls: 'primary', ref: '35', network: 'us-state', r1: 'US:CA' }],
    ['Stateline Avenue', across(P + 20), { cls: 'primary', ref: '604', network: 'us-state', r1: 'US:NV' }],
    ['Exit Road', down(P - 10), { ref: '3A', subclass: 'junction' }],
    ['Dirty Road', down(P + 10), { ref: '101;280', network: 'us-highway' }],
    ['Markup Road', down(P + 12), { ref: '<b>', network: 'us-highway' }],
    ['Letters Road', down(P + 14), { ref: 'FSE', network: 'us-state', r1: 'US:NV' }],
    ['Far Freeway', down(P + 400), { ref: '5', network: 'us-interstate' }],
    ['Split Road', down(P + 30), { cls: 'primary' }], ['Split Road', down(P + 60), { cls: 'primary', ref: '82', network: 'us-state', r1: 'US:CA' }], // the nearest piece decides
    ['Turn Road', down(P + 30), { cls: 'primary', ref: '82', network: 'us-state', r1: 'US:CA' }], ['Turn Road', down(P + 60), { cls: 'primary' }],
  ]) });
  assert.deepEqual(await Roads.refAt('James Lick Freeway', ...seed, mock()), { net: 'US', ref: '101' });
  assert.deepEqual(await Roads.refAt('Skyline Blvd', ...seed, mock()), { net: 'CA', ref: '35' }); // the same matching find() uses
  assert.deepEqual(await Roads.refAt('Stateline Avenue', ...seed, mock()), { net: 'ST', ref: '604' });
  for (const name of ['Exit Road', 'Dirty Road', 'Markup Road', 'Letters Road']) assert.equal(await Roads.refAt(name, ...seed, mock()), false, name); // there, not numbered
  assert.equal(await Roads.refAt('Split Road', ...seed, mock()), false);
  assert.deepEqual(await Roads.refAt('Turn Road', ...seed, mock()), { net: 'CA', ref: '82' });
  for (const name of ['Far Freeway', 'No Such Road']) assert.equal(await Roads.refAt(name, ...seed, mock()), null, name); // not there
  const m = mock(); await Roads.refAt('James Lick Freeway', ...seed, m); assert.deepEqual(m.calls, [TJ, ...urls([one])]);
  await assert.rejects(Roads.refAt('James Lick Freeway', 200, 0, mock()), { code: 'bad' });
  await assert.rejects(Roads.refAt('James Lick Freeway', ...seed, fixture({ [one]: () => new Response(null, { status: 503 }) })), { code: 'busy' });
  const ac = new AbortController(); ac.abort();
  await assert.rejects(Roads.refAt('James Lick Freeway', ...seed, { ...mock(), signal: ac.signal }), { code: 'stopped' });
});

test('shield draws the real sign as paths only, and only a clean route, never its input raw', () => {
  const Art = require('../js/shieldart.js');
  for (const [net, ref] of [['I', '280'], ['US', '101'], ['CA', '1'], ['ST', '35'], ['ST', 'G4'], ['I', 'h1'], ['ST', '9999']]) {
    const s = Roads.shield(net, ref, 24), a = Roads.shieldArt(net, ref, false), wide = ref.length > 2;
    assert.match(s, /^<svg class="shield" viewBox="-6 -6 \d+ 612" width="[\d.]+" height="24" aria-hidden="true" focusable="false">(<path [^<>]*\/>)+<\/svg>$/);
    assert.ok(!/<text|font|\bid=|clip-path|url\(/.test(s) && !s.includes('>' + ref.toUpperCase() + '<'), s);
    assert.equal(a.w, Art[net][wide ? 'w' : 'n'].w); assert.equal(a.h, 600);
    assert.equal(a.parts.filter(p => p.t).length, ref.length, net + ref); // a path for each character
    assert.ok(a.parts.every(p => typeof p.d === 'string' && p.d && typeof p.fill === 'string' && (!p.t || (p.t.length === 4 && p.t.every(Number.isFinite)))));
  }
  const i280 = Roads.shield('I', '280', 30), [, vw, vh] = i280.match(/viewBox="-6 -6 (\d+) (\d+)"/), w = +i280.match(/ width="([\d.]+)"/)[1];
  assert.deepEqual([+vw, +vh], [762, 612]); assert.ok(Math.abs(w - 30 * 750 / 600) < .01, String(w)); // three digits: the wide sign, wider than tall
  assert.ok(!Roads.shield('CA', '1', 24).includes(Art.CA.leg) && Roads.shield('CA', '1', 30).includes(Art.CA.leg)); // the legend from 26 px up
  assert.match(Roads.shield('US', '1', 500), /width="[\d.]+" height="96"/); assert.match(Roads.shield('US', '1', 2), /height="8"/); assert.match(Roads.shield('US', '1'), /height="24"/);
  for (const net of ['I', 'US', 'CA', 'ST']) for (const ref of ['7', '80', '280', '1A2B']) { const a = Roads.shieldArt(net, ref, true); assert.ok(a && a.parts.filter(p => p.t).length === ref.length + (Art[net].leg ? 1 : 0), net + ref); }
  for (const [net, ref] of [['I', '<script>'], ['US', '1"><img src=x>'], ['CA', '12345'], ['XX', '1'], ['I', ''], ['I', null], ['__proto__', '1'], ['ST', '1 2'], ['US', '101;280'], ['ST', 'FSE']]) {
    assert.equal(Roads.shield(net, ref, 24), '', String(ref)); assert.equal(Roads.shieldArt(net, ref, true), null); assert.equal(Roads.shieldLabel(net, ref), '');
  }
  assert.deepEqual(['I', 'US', 'CA', 'ST'].map(n => Roads.shieldLabel(n, n === 'I' ? '280' : '1')), ['Interstate 280', 'US 1', 'California 1', 'Route 1']);
});
