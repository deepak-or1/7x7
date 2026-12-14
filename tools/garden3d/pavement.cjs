'use strict';
const zlib = require('node:zlib');

// Build the city core's pavement distance field from the app's OSM building outlines.
module.exports = function buildPavement({ Geom, M3D }) {
  const area = M3D.buildingData.areas.find(a => a.name === 'sf-core');
  const src = Buffer.from(area.data, 'base64');
  let i = 0, px = 0, py = 0;
  function read() {
    let value = 0, shift = 0, byte;
    do {
      if (i >= src.length) throw Error('Truncated building outline');
      byte = src[i++];
      value |= (byte & 127) << shift;
      shift += 7;
    } while (byte & 128);
    return value;
  }
  function delta() {
    const value = read();
    return (value >>> 1) ^ -(value & 1);
  }

  const [lon, lat] = area.origin, east = 1 / (111320 * Math.cos(lat * Math.PI / 180));
  const size = 1152, scale = size / 32, radius = 12, field = new Uint8Array(size * size).fill(255);

  // Fill each outline to keep a missing building from turning into a second street.
  function fill(ring) {
    let bottom = size, top = 0;
    for (const p of ring) {
      bottom = Math.min(bottom, p[1]);
      top = Math.max(top, p[1]);
    }
    for (let y = Math.max(0, Math.ceil(bottom - .5)); y < top - .5 && y < size; y++) {
      const cuts = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j], b = ring[i];
        if ((a[1] > y + .5) !== (b[1] > y + .5)) cuts.push(a[0] + (b[0] - a[0]) * (y + .5 - a[1]) / (b[1] - a[1]));
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const start = Math.max(0, Math.ceil(cuts[i] - .5)), end = Math.min(size, Math.ceil(cuts[i + 1] - .5));
        if (end > start) field.fill(0, y * size + start, y * size + end);
      }
    }
  }

  function edge(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, n = dx * dx + dy * dy;
    if (!n) return;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - radius)), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx) + radius));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - radius)), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by) + radius));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = y * size + x;
        if (field[k] === 0) continue;
        const u = x + .5 - ax, v = y + .5 - ay, t = Math.max(0, Math.min(1, (u * dx + v * dy) / n));
        const d2 = (u - dx * t) ** 2 + (v - dy * t) ** 2;
        if (d2 < radius * radius) field[k] = Math.min(field[k], Math.round(255 * Math.sqrt(d2) / radius));
      }
    }
  }

  for (let j = 0; j < area.count; j++) {
    read(); // Height.
    const base = read();
    read(); // Roof.
    const count = read();
    let x = px, y = py;
    const ring = [];
    for (let n = 0; n < count; n++) {
      x += delta();
      y += delta();
      if (!n) {
        px = x;
        py = y;
      }
      if (base > 0) continue;
      const [u, v] = Geom.proj([lon + x * east, lat + y / 111320]);
      const p = [(u - 425) * scale, (v - 827) * scale], last = ring.at(-1);
      if (last) edge(...last, ...p);
      ring.push(p);
    }
    fill(ring);
    if (ring.length) edge(...ring.at(-1), ...ring[0]);
  }
  if (i !== src.length) throw Error('Unexpected outline count');
  // Quantize below ground resolution. Linear texture filtering smooths transitions.
  for (let i = 0; i < field.length; i++) field[i] = Math.round(field[i] / 17) * 17;
  return zlib.deflateSync(field, { level: 9 });
};
