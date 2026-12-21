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
