#!/usr/bin/env node
// Makes js/map3d/wiredata.js: which streets of San Francisco have trolleybus wires, streetcar tracks or cable car tracks, from OpenStreetMap
// through the Overpass API.
//
//   node tools/wires3d.js --raw <dir>
//
// --raw: where the answer lives (<dir>/wires.json). It is asked for, once, only when that file is missing; a refusal stops the run. The answer is
// treated as untrusted data: size limit, JSON only, type checks on every field used, points off the city dropped, nothing in it is ever run. An answer is kept only once it has been
// read and found whole, and both files are written under another name first and then renamed: a bad answer, or a run cut short, leaves what was there.
// Kept, as lines of one of three kinds: 0 a street with trolley_wire=yes; 1 a streetcar's or light rail's track in the open with a contact line over it
// (railway=tram or light_rail; not a tunnel, a yard or a siding); 2 a cable car's track (railway=tram, electrified=no: no wires). Ways that continue each other are joined, the second of two
// tracks or roadways side by side (within SIDE metres; of two tracks 7) is left out (of two tracks the line halfway between is kept), and lines are simplified to TOL metres (tracks to 1.2). No names are kept. No packages.
'use strict';
const fs = require('fs'), path = require('path'), https = require('https');
const args = process.argv.slice(2), RAW = args[0] === '--raw' ? args[1] : null; if (!RAW) { console.error('usage: node tools/wires3d.js --raw <dir>'); process.exit(2); }
const BOX = [37.70, -122.52, 37.82, -122.35], SIDE = 16, TOL = 4, SHORT = 35, MAX = 60 << 20, PAD = .02, LEAST = [60, 8, 3], MOST = 5000;   // [south, west, north, east]; metres; bytes; degrees a way may run on past the box; the fewest lines of each kind a whole answer gives; the most points a line may have (js/map3d/street.js reads no more)
const QUERY = `[out:json][timeout:120];(way["trolley_wire"="yes"](${BOX});way["railway"~"^(tram|light_rail)$"](${BOX}););out geom;`;
const post = body => new Promise((done, fail) => { const data = Buffer.from('data=' + encodeURIComponent(body)), req = https.request({ hostname: 'overpass-api.de', path: '/api/interpreter', method: 'POST', timeout: 200000, headers: { 'User-Agent': 'map-data-fetch/1.0', 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': data.length } }, r => {
  const p = []; let n = 0; r.on('data', d => { n += d.length; if (n > MAX) return req.destroy(new Error('answer over size limit')); p.push(d); }); r.on('end', () => r.statusCode === 200 ? done(Buffer.concat(p)) : fail(new Error('refused: HTTP ' + r.statusCode))); r.on('error', fail); });
  req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', fail); req.end(data); });

const O = [-122.52, 37.70], KY = 111320, KX = KY * Math.cos(O[1] * Math.PI / 180), num = v => typeof v === 'number' && Number.isFinite(v), str = v => typeof v === 'string' ? v : '';
const len = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
const toSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0; return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]); };
const simplify = (p, tol = TOL) => { if (p.length < 3) return p; let w = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const d = toSeg(p[i], p[0], p[p.length - 1]); if (d > w) { w = d; k = i; } } return w > tol ? simplify(p.slice(0, k + 1), tol).slice(0, -1).concat(simplify(p.slice(k), tol)) : [p[0], p[p.length - 1]]; };

function kindOf(t) {
  if (str(t.railway)) return str(t.tunnel) && t.tunnel !== 'no' || str(t.covered) === 'yes' || str(t.service) ? -1 : t.electrified === 'no' ? (t.railway === 'tram' ? 2 : -1) : t.electrified === 'contact_line' ? 1 : -1;
  return t.trolley_wire === 'yes' && str(t.highway) && t.highway !== 'service' && str(t.name) && !(str(t.tunnel) && t.tunnel !== 'no') ? 0 : -1;
}
// ways end to end: from each way on to the one that goes straightest on, both ways
function join(W) {
  const at = new Map(), key = p => p[0].toFixed(1) + ',' + p[1].toFixed(1), used = new Set(), out = []; W.forEach(w => { for (const p of [w[0], w[w.length - 1]]) { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(w); } });
  const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const on = p => { for (;;) { const e = p[p.length - 1], d = dir(p[p.length - 2], e); let best = null, bc = .8; for (const w of at.get(key(e)) || []) { if (used.has(w)) continue; const q = key(w[0]) === key(e) ? w : w.slice().reverse(), f = dir(q[0], q[1]), c = d[0] * f[0] + d[1] * f[1]; if (c > bc) { bc = c; best = [w, q]; } } if (!best) return p; used.add(best[0]); p = p.concat(best[1].slice(1)); } };
  for (const w of W.slice().sort((a, b) => len(b) - len(a))) if (!used.has(w)) { used.add(w); out.push(on(on(w).reverse())); } return out;
}
// each line's stretches that no longer line runs beside
function single(L, mid) {
  const G = 50, side = mid ? 7 : SIDE, M = new Map(), out = [], ck = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G), sample = p => { const S = []; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.max(1, Math.ceil(l / 6)), d = [(p[i][0] - p[i - 1][0]) / (l || 1), (p[i][1] - p[i - 1][1]) / (l || 1)]; for (let q = i > 1 ? 1 : 0; q <= n; q++) S.push([p[i - 1][0] + d[0] * l * q / n, p[i - 1][1] + d[1] * l * q / n, d[0], d[1], p, S.length]); } return S; };
  const near = (o, s) => o[4] === s[4] && Math.abs(o[5] - s[5]) < 14;   // (the same stretch of the same line; a line may come back beside itself, out on one track and home on the other)
  // (mid: a line with another beside it 2 to 8 m off, the two tracks of a street, is moved halfway to it: how far, averaged over 120 m, so it does not jump where the other ends)
  const all = new Map(); if (mid) for (const p of L) for (const s of sample(p)) { const k = ck(s[0], s[1]); if (!all.has(k)) all.set(k, []); all.get(k).push(s); }
  const halfway = S => { const w = S.map(s => { let b = 0, bd = 8; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const o of all.get(ck(s[0] + a * G, s[1] + c * G)) || []) { if (near(o, s) || Math.abs(o[2] * s[2] + o[3] * s[3]) < .9) continue; const x = o[0] - s[0], y = o[1] - s[1], u = y * s[2] - x * s[3]; if (Math.abs(x * s[2] + y * s[3]) < 4 && Math.abs(u) > 2 && Math.abs(u) < bd) { bd = Math.abs(u); b = u; } } return b; });
    return S.map((s, i) => { let t = 0, n = 0; for (let q = Math.max(0, i - 10); q <= Math.min(S.length - 1, i + 10); q++) if (w[q]) { t += w[q]; n++; } const e = n ? t / n / 2 : 0; return [s[0] - s[3] * e, s[1] + s[2] * e, s[2], s[3], s[4], s[5]]; }); };
  for (const p of L.sort((a, b) => len(b) - len(a))) { let S = sample(p); if (mid) S = halfway(S);
    const beside = (s, r, c) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of M.get(ck(s[0] + a * G, s[1] + b * G)) || []) if (!near(o, s) && Math.abs(o[2] * s[2] + o[3] * s[3]) > c && Math.hypot(o[0] - s[0], o[1] - s[1]) < r) return true; return false; }, put = s => { const k = ck(s[0], s[1]); if (!M.has(k)) M.set(k, []); M.get(k).push(s); }, free = S.map(s => { const f = !beside(s, side, .85); put(s); return f; });
    // (mid: where one track leaves another its stretch begins on that one, up to 60 m back, so no gap is left at a junction)
    for (let i = 0; i < S.length;) { if (!free[i]) { i++; continue; } let j = i, i0 = i; while (j + 1 < S.length && free[j + 1]) j++; let j0 = j; if (mid) { while (i0 > 0 && i - i0 < 10 && !beside(S[i0], 3.2, .85)) i0--; while (j0 + 1 < S.length && j0 - j < 10 && !beside(S[j0], 3.2, .85)) j0++; } const r = S.slice(i0, j0 + 1); if (r.length > 1 && len(r) > SHORT) out.push(simplify(r.map(s => [s[0], s[1]]), mid ? 1.2 : TOL)); i = j + 1; } }
  return out;
}

(async () => {
  const file = path.join(RAW, 'wires.json'), had = fs.existsSync(file), write = (f, d) => { fs.writeFileSync(f + '.part', d); fs.renameSync(f + '.part', f); }; if (had && fs.statSync(file).size > MAX) throw new Error('the saved answer is over the size limit');
  const buf = had ? fs.readFileSync(file) : await post(QUERY), inBox = q => q.lat > BOX[0] - PAD && q.lat < BOX[2] + PAD && q.lon > BOX[1] - PAD && q.lon < BOX[3] + PAD;
  const j = JSON.parse(buf.toString('utf8')); if (!j || !Array.isArray(j.elements) || /error|timed out/i.test(str(j.remark))) throw new Error('the answer is not whole');
  const sets = [[], [], []], seen = new Set();
  for (const e of j.elements) { if (!e || e.type !== 'way' || seen.has(e.id) || !Array.isArray(e.geometry)) continue; seen.add(e.id); const k = kindOf(e.tags && typeof e.tags === 'object' ? e.tags : {}); if (k < 0) continue;
    const p = e.geometry.filter(q => q && num(q.lat) && num(q.lon) && inBox(q)).map(q => [(q.lon - O[0]) * KX, (q.lat - O[1]) * KY]); if (p.length > 1) sets[k].push(p); }
  const bytes = [], uv = v => { do { let b = v & 127; v = Math.floor(v / 128); if (v) b |= 128; bytes.push(b); } while (v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v); let x = 0, y = 0, n = 0;
  sets.forEach((W, kind) => { const L = single(join(W), kind > 0); let m = 0; if (L.length < LEAST[kind]) throw new Error(`the answer is not whole: ${L.length} lines of kind ${kind}`); for (const p of L) { if (p.length > MOST) throw new Error('a line of too many points'); uv(kind + 3 * p.length); for (const q of p) { const a = Math.round(q[0]), b = Math.round(q[1]); sv(a - x); sv(b - y); x = a; y = b; } n++; m += len(p); } console.log(`kind ${kind}: ${W.length} ways, ${L.length} lines, ${(m / 1000).toFixed(1)} km`); });
  if (!had) { fs.mkdirSync(RAW, { recursive: true }); write(file, buf); }
  const out = '// Generated by tools/wires3d.js (do not edit by hand): the streets of San Francisco with trolleybus wires (kind 0), streetcar tracks under a wire (1) and cable car\n'
    + '// tracks (2), from OpenStreetMap (Overpass API). data: base64 bytes of varints (7 bits a byte, low first, high bit = more); per line kind + 3 * points, then the points as\n'
    + '// zigzag-signed steps in whole metres east and north, each from the point before (the first from origin). Read by js/map3d/street.js wires.\n'
    + `window.M3D = window.M3D || {};\nwindow.M3D.wireData = ${JSON.stringify({ origin: O, count: n, data: Buffer.from(bytes).toString('base64'), source: 'OpenStreetMap contributors, ODbL' })};\n`;
  write(path.join(__dirname, '../js/map3d/wiredata.js'), out); console.log(`js/map3d/wiredata.js: ${out.length} bytes`);
})().catch(e => { console.error(String(e && e.message || e)); process.exit(1); });
