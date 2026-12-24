'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Generate street-facing lots and pack the road segments used to paint pavement.
module.exports = function buildLots({ Geom: G, HP, GEO }, roads, west) {
  const open = ['Golden Gate Park', 'Presidio', 'Alcatraz'];
  const names = GEO.hoods.filter(h => h.region === 'sf').map(h => h.name);
  const districts = names.filter(name => !west.names.includes(name) && !open.includes(name)).map(name => {
    const polys = HP.find(h => h.name === name).polys.map(p => p.map(r => r.map(G.proj)));
    const [left, top, right, bottom] = G.bboxOf(polys.flat());
    return {
      name,
      contains: (x, z) => x >= left && x <= right && z >= top && z <= bottom && G.inPolys(polys, x, z),
      chunks: {}
    };
  });
  const left = 371, top = 804, scale = 40, width = 100 * scale, height = 100 * scale, unit = 600;
  const lines = new Map(), places = new Map();
  const fronts = [], paint = [];

  const cell = (x, z) => x * 65536 + z;
  function add(store, key, item) {
    if (!store.has(key)) store.set(key, []);
    store.get(key).push(item);
  }

  // Split a frontage where the centerline deviates too far from the chord.
  function runs(points, type, i, j) {
    const [x, z] = points[i], [u, v] = points[j], dx = u - x, dz = v - z, len = Math.hypot(dx, dz);
    let split = 0, dist = .023;
    for (let k = i + 1; k < j; k++) {
      const [a, b] = points[k], t = Math.max(0, Math.min(1, ((a - x) * dx + (b - z) * dz) / (len * len || 1)));
      const d = Math.hypot(a - x - dx * t, b - z - dz * t);
      if (d > dist) {
        dist = d;
        split = k;
      }
    }
    if (split) {
      runs(points, type, i, split);
      runs(points, type, split, j);
    } else if (len > .45 && len < 6.5) {
      fronts.push({ x, z, dx: dx / len, dz: dz / len, len, type, first: i === 0, last: j === points.length - 1 });
    }
  }

  for (const { line, type } of roads) {
    runs(line, type, 0, line.length - 1);
    for (let j = 1; j < line.length; j++) {
      const a = line[j - 1], b = line[j], segment = { a, b, type };
      const [x, z] = a, [u, v] = b;
      if (Math.max(x, u) < left || Math.min(x, u) > left + 100 ||
          Math.max(z, v) < top || Math.min(z, v) > top + 100) continue;
      // Index candidates by cells expanded past the largest lot radius.
      for (let i = Math.floor(Math.min(x, u) - .55); i <= Math.max(x, u) + .55; i++) {
        for (let k = Math.floor(Math.min(z, v) - .55); k <= Math.max(z, v) + .55; k++) {
          add(lines, cell(i, k), segment);
        }
      }
      // Class 2 has its own road mesh.
      if (type !== 2) paint.push(x - left, z - top, u - left, v - top, type);
    }
  }

  function clearRoad(box, { a, b, type }) {
    let lo = 0, hi = 1;
    const clear = type === 2 ? .147 : type === 3 ? .094 : .078;
    const { x, z, c, s, d, w } = box;
    for (const [nx, nz, r] of [[c, s, d + clear], [-s, c, w + clear]]) {
      const t = (a[0] - x) * nx + (a[1] - z) * nz, m = (b[0] - a[0]) * nx + (b[1] - a[1]) * nz;
      if (Math.abs(m) < 1e-9) {
        if (Math.abs(t) >= r) return true;
        continue;
      }
      const p = (-r - t) / m, q = (r - t) / m;
      lo = Math.max(lo, Math.min(p, q));
      hi = Math.min(hi, Math.max(p, q));
      if (lo >= hi) return true;
    }
    return false;
  }

  // Separating axes of two rotated building footprints, with party wall clearance.
  function separate(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    if (Math.abs(dx) > .65 || Math.abs(dz) > .65) return true;
    const dot = Math.abs(a.c * b.c + a.s * b.s), cross = Math.abs(a.c * b.s - a.s * b.c);
    for (const [p, q] of [[a, b], [b, a]]) {
      if (Math.abs(dx * p.c + dz * p.s) > p.d + dot * q.d + cross * q.w + .004) return true;
      if (Math.abs(dz * p.c - dx * p.s) > p.w + dot * q.w + cross * q.d + .004) return true;
    }
    return false;
  }

  const tau = Math.PI * 2;
  let lotCount = 0;
  function place(x, z, yaw, depth, width, flags) {
    // Test the same quantized footprint that the renderer will decode.
    const px = Math.round((x - left) * unit), pz = Math.round((z - top) * unit);
    const angle = Math.round(yaw * 65536 / tau) & 65535;
    const wd = Math.round(width * 500), dp = Math.round(depth * 1000);
    const box = {
      x: left + px / unit, z: top + pz / unit,
      c: Math.cos(angle * tau / 65536), s: -Math.sin(angle * tau / 65536),
      w: wd / 1000, d: dp / 2000
    };
    const key = cell(Math.floor(box.x), Math.floor(box.z));
    const hood = districts.find(h => h.contains(box.x, box.z));
    if (!hood) return false;
    for (const edge of lines.get(key) || []) if (!clearRoad(box, edge)) return false;
    for (const other of places.get(key) || []) if (!separate(box, other)) return false;
    for (const a of [-box.d, box.d]) {
      for (const b of [-box.w, box.w]) {
        if (!hood.contains(box.x + a * box.c - b * box.s, box.z + a * box.s + b * box.c)) return false;
      }
    }
    for (let a = Math.floor(box.x - .65); a <= box.x + .65; a++) {
      for (let b = Math.floor(box.z - .65); b <= box.z + .65; b++) add(places, cell(a, b), box);
    }
    const chunk = cell(Math.floor(box.x / 12), Math.floor(box.z / 12));
    const buf = Buffer.alloc(9);
    buf.writeUInt16LE(px, 0);
    buf.writeUInt16LE(pz, 2);
    buf.writeUInt16LE(angle, 4);
    buf[6] = dp;
    buf[7] = wd;
    buf[8] = flags;
    (hood.chunks[chunk] ||= []).push(buf);
    lotCount++;
    return true;
  }

  // Start with long frontages. Short edges can fill corners and winding streets.
  fronts.sort((a, b) => b.len - a.len);
  for (const { x, z, dx, dz, len, type, first, last } of fronts) {
    const start = first ? .144 : .023, end = last ? .144 : .023, run = len - start - end;
    if (run < .175) continue;
    const seed = Math.abs(Math.sin(x * 13.67 + z * 81.23));
    const n = Math.max(1, Math.round(run / (.253 + seed * .049))), step = run / n;
    for (const side of [-1, 1]) {
      const c = side * dz, s = -side * dx, turn = Math.atan2(-s, c);
      const gap = n >= 4 && Math.abs(Math.sin(z * 135.1 + x * 84.34 + side)) > .53 ? 1 + Math.floor((n - 2) * seed) : -1;
      const boundary = j => start + j * step + (j === 0 || j === n ? 0 : .018 * Math.sin(z * 7.1 + x * 17.4 + side + j * 1.59));
      for (let j = 0; j < n; j++) {
        const lo = boundary(j), hi = boundary(j + 1), t = (lo + hi) / 2;
        const u = x + t * dx, v = z + t * dz;
        const inset = (type === 2 ? .201 : type === 3 ? .145 : .126) + .01 * seed;
        const flags = (j === gap ? 1 : 0) | (type === 2 ? 2 : 0) | (type === 3 ? 4 : 0);
        for (const [depth, w] of [[.158 - .018 * seed, hi - lo - .012], [.117, hi - lo - .025], [.104, Math.min(hi - lo - .035, .201)]]) {
          if (w >= .146 && place(u - c * (inset + depth / 2), v - s * (inset + depth / 2), turn, depth, w, flags)) break;
        }
      }
    }
  }

  // Use local tangents to fill the outside of bends, with smaller planted lots on hills where needed.
  const slopes = new Set(['Twin Peaks', 'West of Twin Peaks', 'Diamond Heights', 'Glen Park', 'Seacliff', 'Lakeshore', 'Bernal Heights', 'Visitacion Valley', 'Excelsior']);
  for (const { line, type } of roads) {
    const arc = [0];
    for (let i = 1; i < line.length; i++) arc.push(arc[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const end = arc.at(-1);
    if (end < .32) continue;
    const sample = t => {
      let i = 1;
      while (i + 1 < line.length && t > arc[i]) i++;
      const k = Math.min(1, Math.max(0, (t - arc[i - 1]) / (arc[i] - arc[i - 1] || 1)));
      return line[i].map((v, j) => line[i - 1][j] + k * (v - line[i - 1][j]));
    };
    const n = Math.max(1, Math.round((end - .2) / .267));
    for (let j = 0; j < n; j++) {
      const t = .102 + (end - .204) * (j + .5) / n;
      const [x, z] = sample(t), [a, b] = sample(t - .095), [u, v] = sample(t + .095), len = Math.hypot(u - a, v - b);
      if (len < .1) continue;
      for (const side of [-1, 1]) {
        const c = (v - b) * side / len, s = (a - u) * side / len, turn = Math.atan2(-s, c);
        const hood = districts.find(h => h.contains(x - c * .225, z - s * .225));
        if (!hood) continue;
        const hill = slopes.has(hood.name);
        if (!hill && line.length <= 2) continue;
        const flags = type === 2 ? 2 : type === 3 ? 4 : 0;
        const inset = type === 2 ? .211 : type === 3 ? .149 : .135;
        const steps = hill ? [[.157, .242], [.128, .198], [.113, .164]] : [[.139, .213], [.12, .186]];
        let built = false;
        for (const [depth, w] of steps) {
          const setback = inset + depth * .5;
          if (place(x - c * setback, z - s * setback, turn, depth, w, flags)) {
            built = true;
            break;
          }
        }
        if (!built && hill && Math.abs(Math.sin(x * 7.3 + z * 11 + side)) > .58) {
          const setback = inset + .073;
          place(x - c * setback, z - s * setback, turn, .124, .142, flags | 1);
        }
      }
    }
  }

  const lots = {};
  for (const { name, chunks } of districts) {
    lots[name] = Object.fromEntries(Object.entries(chunks).map(([key, buffers]) => [key, Buffer.concat(buffers).toString('base64')]));
  }
  // Each road segment carries four unsigned 16-bit endpoint coordinates and one class byte.
  const encoded = Buffer.alloc(paint.length / 5 * 9);
  for (let i = 0, j = 0; i < paint.length; i += 5, j += 9) {
    for (let k = 0; k < 4; k++) {
      encoded.writeUInt16LE(Math.min(65535, Math.max(0, Math.round(paint[i + k] * unit))), j + 2 * k);
    }
    encoded[j + 8] = paint[i + 4];
  }
  const worker = 'const width=' + width + ',height=' + height + ',scale=' + scale + ',unit=' + unit +
    ';let bytes=atob("' + encoded.toString('base64') + '");\n' + fs.readFileSync(path.join(__dirname, 'paint.js'), 'utf8');
  return { garden: { names, open, left, top, width, height, scale, unit, lots }, worker, lotCount };
};
