'use strict';

// Trace the street graph in five western neighborhoods and keep the near-rectangular faces.
module.exports = function buildAvenues({ Geom: G, HP }, roads) {
  const names = ['Outer Sunset', 'Inner Sunset', 'Parkside', 'Inner Richmond', 'Outer Richmond'];
  const polys = HP.filter(h => names.includes(h.name))
    .map(h => h.polys.map(p => p.map(r => r.map(G.proj))));
  const [xmin, zmin, xmax, zmax] = G.bboxOf(polys.flat(2));
  const left = Math.floor(xmin) - 1, top = Math.floor(zmin) - 1;
  const scale = 48, width = (Math.ceil(xmax) - left + 1) * scale, height = (Math.ceil(zmax) - top + 1) * scale;
  const nodes = new Map(), divided = new Set();

  function node(p) {
    const key = p.map(v => Math.round(v * 1000)).join(',');
    if (!nodes.has(key)) nodes.set(key, { p, adj: [], seen: new Set() });
    return nodes.get(key);
  }

  for (const { cnn, name, type, line } of roads) {
    // Connect the junctions along State Route 1. Its divided carriageways
    // have their own mesh, so only the endpoints are needed for block faces.
    let points = line;
    if (type === 2) {
      const route1 = (name === '19TH AVE' && cnn <= 927201) ||
        name === 'CROSSOVER DR' || name === 'PARK PRESIDIO BLVD';
      if (!route1) continue;
      points = [line[0], line.at(-1)];
    }
    if (!points.some(([x, z]) => x >= left - 1 && x <= xmax + 2 && z >= top - 1 && z <= zmax + 2)) continue;
    for (let i = 1; i < points.length; i++) {
      const a = node(points[i - 1]), b = node(points[i]);
      if (a === b) continue;
      if (type === 2) {
        divided.add(a.p);
        divided.add(b.p);
      }
      if (!a.adj.includes(b)) {
        a.adj.push(b);
        b.adj.push(a);
      }
    }
  }
  for (const { p, adj } of nodes.values()) {
    const angle = ({ p: [x, z] }) => Math.atan2(z - p[1], x - p[0]);
    adj.sort((a, b) => angle(a) - angle(b));
  }

  // Walk each directed edge with the face interior to the left.
  function face(a, b) {
    const ring = [];
    while (!a.seen.has(b)) {
      a.seen.add(b);
      ring.push(a.p);
      const list = b.adj;
      [a, b] = [b, list[(list.indexOf(a) + list.length - 1) % list.length]];
    }
    return ring;
  }

  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  function simplify(ring) {
    for (let j = 0; j < ring.length && ring.length > 4;) {
      const a = ring[(j + ring.length - 1) % ring.length], b = ring[j], c = ring[(j + 1) % ring.length];
      if (len(a, b) + len(b, c) - len(a, c) < .045 && Math.abs(G.area([a, b, c])) < len(a, c) * .034) {
        ring.splice(j, 1);
      } else j++;
    }
  }

  const quads = [];
  for (const a of nodes.values()) {
    for (const b of a.adj) {
      if (a.seen.has(b)) continue;
      const r = face(a, b), area = -G.area(r);
      if (area < .23 || area > 3.3) continue;
      const center = G.centroid(r);
      if (!polys.some(p => G.inPolys(p, ...center))) continue;
      simplify(r);
      if (r.length !== 4) continue;
      if (len(r[0], r[1]) < len(r[1], r[2])) r.push(r.shift());
      const lengths = r.map((p, i) => len(p, r[(i + 1) % 4]));
      if (Math.min(...lengths) < .46 || Math.max(...lengths) > 3.25 || Math.max(lengths[1], lengths[3]) > 1.23) continue;
      if (r.some(([x, z], i) => {
        const [ax, az] = r[(i + 3) % 4], [bx, bz] = r[(i + 1) % 4];
        return Math.abs((ax - x) * (bx - x) + (az - z) * (bz - z)) > .22 * lengths[i] * lengths[(i + 3) % 4];
      })) continue;
      const wide = Number(divided.has(r[0]) && divided.has(r[1])) + 2 * Number(divided.has(r[2]) && divided.has(r[3]));
      const q = r.flat().map((v, i) => Math.round((v - (i % 2 ? top : left)) * 10000));
      if (wide) q.push(wide);
      quads.push(q);
    }
  }
  return { names, left, top, width, height, scale, quads };
};
