#!/usr/bin/env node
// Makes js/map3d/citylight.png: how much light each part of San Francisco gives by night, and where its bigger streets run, for the 3D map's night and its far day (js/map3d/far.js).
//
//   node tools/citylight3d.js [out.png]
//
// No download and no package: it is worked out from four files of this repository: js/map3d/garden-worker.js (the City's street centrelines, each with its class; DataSF, public domain, tools/garden3d), js/map3d/buildings.js
// (building outlines and heights; OpenStreetMap, credited in the app under Settings, tools/buildings3d.js), and data/geo.js and js/geom.js, which put them on the map. No photograph and no satellite picture. The same files always give the same picture.
// Run it again after any of them changes. 512 x 512 over the square of 100 by 100 map units (143 m each) from (371, 804), a pixel 28 m:
//   red    the light a block gives: its streets by their class, and its floors over its ground
//   green  the streets alone, by their size: 1 a main street, a third a side street, 0 between them
//   blue   the red spread wide: how near a point is to where the city is dense
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), root = path.join(__dirname, '..');
const N = 512, X0 = 371, Z0 = 804, S = 100, K = N / S, SS = 4, UNIT = 143, FLOOR = 3.5;   // (SS: sub-pixels to a pixel; metres to a map unit, to a floor)
const cl = v => Math.max(0, Math.min(1, v));

// the streets: [x, z, x, z, class] in map units from the square's corner; class 3 the main streets, 4 the collectors, 5 the rest
function streets(text) { const m = /bytes=atob\("([^"]+)"\)/.exec(text); if (!m) throw new Error('js/map3d/garden-worker.js: no street data found'); const b = Buffer.from(m[1], 'base64'), out = []; if (b.length % 9) throw new Error('js/map3d/garden-worker.js: the street data is not whole records of 9 bytes');
  for (let i = 0; i < b.length; i += 9) out.push([b.readUInt16LE(i) / 600, b.readUInt16LE(i + 2) / 600, b.readUInt16LE(i + 4) / 600, b.readUInt16LE(i + 6) / 600, b[i + 8]]); return out; }
// the buildings: [x, z, m2, height in m], x and z the map's
function buildings() {
  const window = {}, c = vm.createContext({ window, atob }); for (const f of ['data/geo.js', 'js/geom.js', 'js/map3d/buildings.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
  const out = [], D = window.M3D.buildingData; for (const a of D.areas) { if (!/^sf/.test(a.id || a.name)) continue; const s = Buffer.from(a.data, 'base64'), [lon0, lat0] = a.origin; let i = 0, px = 0, py = 0;
    const uv = () => { let v = 0, k = 1, q; do { q = s[i++]; v += (q & 127) * k; k *= 128; } while (q & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
    while (i < s.length) { const h = uv(); uv(); uv(); const n = uv(), p = []; let x = 0, y = 0, A = 0, mx = 0, my = 0; for (let k = 0; k < n; k++) { if (k) { x += sv(); y += sv(); } else { x = px += sv(); y = py += sv(); } p.push([x, y]); mx += x / n; my += y / n; }
      for (let k = 0; k < n; k++) { const q = p[(k + 1) % n]; A += (p[k][0] * q[1] - q[0] * p[k][1]) / 2; } const g = window.Geom.proj([lon0 + mx / (111320 * Math.cos(lat0 * Math.PI / 180)), lat0 + my / 111320]); out.push([g[0], g[1], Math.abs(A), h]); } }
  return out; }

// how much of each pixel the streets of one class cover, w sub-pixels wide
function cover(segs, kind, w) { const M = N * SS, on = new Uint8Array(M * M), r = w / 2 - 0.2; for (const s of segs) { if (s[4] !== kind) continue; const [ax, ay, bx, by] = s.slice(0, 4).map(v => v * K * SS), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r)); y <= Math.min(M - 1, Math.ceil(Math.max(ay, by) + r)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r)); x <= Math.min(M - 1, Math.ceil(Math.max(ax, bx) + r)); x++) { const t = l2 ? cl(((x - ax) * dx + (y - ay) * dy) / l2) : 0; if ((ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2 <= r * r) on[y * M + x] = 1; } }
  const out = new Float64Array(N * N); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) if (on[y * M + x]) out[(y / SS | 0) * N + (x / SS | 0)] += 1 / (SS * SS); return out; }
// a soft blur, s pixels; at the picture's edge it goes on mirrored
function blur(a, s) { const r = Math.floor(4 * s + 0.5), g = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / s) ** 2)), sum = g.reduce((p, q) => p + q, 0), at = i => { i = (i % (2 * N) + 2 * N) % (2 * N); return i < N ? i : 2 * N - 1 - i; }; let src = a;
  for (const [st, ln] of [[N, 1], [1, N]]) { const o = new Float64Array(N * N); for (let l = 0; l < N; l++) for (let i = 0; i < N; i++) { let v = 0; for (let k = -r; k <= r; k++) v += g[k + r] * src[l * ln + at(i + k) * st]; o[l * ln + i * st] = v / sum; } src = o; } return src; }
const top = a => a.reduce((m, v) => Math.max(m, v), 0), part = (l, p) => { l.sort((a, b) => a - b); const i = (l.length - 1) * p, j = Math.floor(i); return l[j] + ((l[j + 1] ?? l[j]) - l[j]) * (i - j); };

function picture(segs, blds) {
  const l3 = cover(segs, 3, 6), l4 = cover(segs, 4, 5), l5 = cover(segs, 5, 4), flo = new Float64Array(N * N); for (const [x, z, A, h] of blds) { const i = Math.trunc((x - X0) * K), j = Math.trunc((z - Z0) * K); if (i >= 0 && j >= 0 && i < N && j < N) flo[j * N + i] += A * Math.min(h, 200) / FLOOR; }
  const cell = (UNIT / K) ** 2, dense = blur(flo, 1.6).map(v => v / cell), street = blur(l3.map((v, i) => v + 0.55 * l4[i] + 0.33 * l5[i]), 2), full = part(Array.from(street).filter(v => v > 0.05), 0.97), most = top(street);   // (dense: floors over ground)
  const g3 = blur(l3, 0.55), g4 = blur(l4, 0.55), wide = blur(street.map((v, i) => 0.35 * v / most + 1 - Math.exp(-dense[i] / 3)), 2 * K), wm = top(wide), px = Buffer.alloc(N * N * 3), b = v => Math.floor(cl(v) * 255 + 0.5);
  for (let i = 0; i < N * N; i++) { px[i * 3] = b(0.55 * cl(street[i] / full) + 0.62 * (1 - Math.exp(-dense[i] / 4.2))); px[i * 3 + 1] = b(1.5 * g3[i] + 0.77 * g4[i]); px[i * 3 + 2] = b(cl(wide[i] / wm) ** 0.8); } return px; }

// a PNG, each line by the filter that leaves the least of it
function png(px, w, h) { const n = 3, row = w * n, raw = Buffer.alloc((row + 1) * h), crcT = Array.from({ length: 256 }, (_, c) => { for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = b => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }, u32 = v => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b; };
  const pae = (a, b, c) => { const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c); return x <= y && x <= z ? a : y <= z ? b : c; };
  for (let y = 0; y < h; y++) { let best = null, bs = Infinity; for (let f = 0; f < 5; f++) { const o = Buffer.alloc(row + 1); o[0] = f; let s = 0; for (let i = 0; i < row; i++) { const v = px[y * row + i], a = i >= n ? px[y * row + i - n] : 0, b = y ? px[(y - 1) * row + i] : 0, c = y && i >= n ? px[(y - 1) * row + i - n] : 0, d = (v - [0, a, b, (a + b) >> 1, pae(a, b, c)][f]) & 255; o[i + 1] = d; s += d < 128 ? d : 256 - d; } if (s < bs) { bs = s; best = o; } } best.copy(raw, y * (row + 1)); }
  const chunk = (t, d) => { const q = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([u32(d.length), q, u32(crc(q))]); };
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.concat([u32(w), u32(h), Buffer.from([8, 2, 0, 0, 0])])), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]); }

if (require.main === module) {
  const segs = streets(fs.readFileSync(path.join(root, 'js/map3d/garden-worker.js'), 'utf8')), blds = buildings(), out = process.argv[2] || path.join(root, 'js/map3d/citylight.png'), file = png(picture(segs, blds), N, N); fs.writeFileSync(out, file);
  console.log(`${path.relative(root, out)}: ${N} x ${N}, ${(file.length / 1024).toFixed(0)} KB, from ${segs.length} pieces of street and ${blds.length} buildings`);
}
module.exports = { streets, buildings, picture, png, N, X0, Z0, S };
