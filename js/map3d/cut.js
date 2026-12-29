// Seven by Seven, the 3D map: only the part of a big mesh that is in the picture is sent to the graphics card. three.js leaves a mesh out when all of it is out of view, and sends the whole of it otherwise: the ground is a few
// meshes as large as the city, so with a few streets on the screen nine triangles in ten of a frame were worked out for nothing, and again for the shadows. Here a mesh's list of triangles is cut, in the order it is in, into runs of
// RUN, with the box each run lies in; a frame (and the shadows' own view) sends the runs whose box is in view, in the same order. What is left out could not have reached a pixel, so the picture is the same to the bit.
// make(THREE, renderer, o): know(material, how) says which meshes may be cut, by what they are drawn with, and how far their shaders move a point from where the mesh has it (below); the boxes are worked out in short turns after a
// mesh is first drawn, which until then is sent whole. js/map3d.js ?m3d-fast=old: none of it.
// how: { up, low: how far above and below its place a point may be drawn (map units; numbers or functions), foot: true where a point may be drawn as low as the mesh's lowest (a building that is still growing), tall: how much taller than made (a function),
//   side: how far to the side (a number or a function), wide: how much wider than the screen the view is taken, as a share of it (what is widened by pixels), moves: true where the points' heights are written again and again within up and low }
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, RUN = 768, SET = 16, LEAST = 12288, GAP = 768, AGAIN = 8, val = v => typeof v === 'function' ? v() : v || 0;   // (RUN: indices to a run, 256 triangles; SET: runs to a set, looked at together first; LEAST: a mesh with fewer indices is sent as it is; GAP: so few between two runs in view are sent along; AGAIN: a mesh whose list or points change more often is left alone)
  // the four sides of a view as numbers a, b, c, d, with a*x + b*y + c*z + d >= 0 inside: m, the 16 numbers of projection * view * world; w: 1, or a little more for a wider view
  function sides(m, w, out) { for (let i = 0; i < 4; i++) { const r = i >> 1, s = i & 1 ? -1 : 1; for (let k = 0; k < 4; k++) out[i * 4 + k] = m[k * 4 + 3] * w + s * m[k * 4 + r]; } return out; }
  // the boxes of a list of corners (ix: null, one after another), a run at a time until end() says stop: t.i counts the runs done. True once all are
  function boxes(t, end) {
    const { ix, P, st, of, k, n, B, S } = t; while (t.i < t.runs) { const r = t.i, a = r * RUN, e = Math.min(n, a + RUN); let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let j = a; j < e; j++) { const v = (ix ? ix[j] : j) * st + of, x = P[v], y = P[v + 1], z = P[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const o = r * 6; B[o] = x0 * k; B[o + 1] = y0 * k; B[o + 2] = z0 * k; B[o + 3] = x1 * k; B[o + 4] = y1 * k; B[o + 5] = z1 * k; const q = (r / SET | 0) * 6; for (let c = 0; c < 3; c++) { if (B[o + c] < S[q + c] || r % SET === 0) S[q + c] = B[o + c]; if (B[o + 3 + c] > S[q + 3 + c] || r % SET === 0) S[q + 3 + c] = B[o + 3 + c]; }
      if (B[o + 1] < t.foot) t.foot = B[o + 1]; t.i++; if ((t.i & 7) === 0 && end()) break; }
    return t.i >= t.runs;
  }
  // the pieces of from..to in view, as [start, count, ...] in out; answers how many. A box is out when its corner furthest into the view is: which corner that is, and all a point may be moved by, is worked out once for each side of the view (q: where in a
  // box, V: what it counts for, and how much over), so a run costs a few sums. SET runs are looked at together first
  const q = new Int32Array(12), V = new Float64Array(16);
  function pick(t, P, from, to, how, out) {
    const B = t.B, S = t.S, up = val(how.up) + 0.02, low = val(how.low) + 0.02, side = val(how.side) + 0.02, tall = Math.max(1, how.tall ? how.tall() : 1), base = t.foot * (tall - 1); let n = 0, last = -1;
    for (let i = 0, j = 0; i < 16; i += 4, j += 3) { const a = P[i], b = P[i + 1], c = P[i + 2]; q[j] = a > 0 ? 3 : 0; q[j + 1] = b > 0 ? 4 : 1; q[j + 2] = c > 0 ? 5 : 2; V[i] = a; V[i + 2] = c; V[i + 3] = P[i + 3] + (Math.abs(a) + Math.abs(c)) * side + (b > 0 ? b * (up - base) : how.foot ? b * (t.foot - low) : -b * low); V[i + 1] = b > 0 ? b * tall : how.foot ? 0 : b; }
    const q0 = q[0], q1 = q[1], q2 = q[2], q3 = q[3], q4 = q[4], q5 = q[5], q6 = q[6], q7 = q[7], q8 = q[8], q9 = q[9], q10 = q[10], q11 = q[11], a0 = V[0], b0 = V[1], c0 = V[2], d0 = V[3], a1 = V[4], b1 = V[5], c1 = V[6], d1 = V[7], a2 = V[8], b2 = V[9], c2 = V[10], d2 = V[11], a3 = V[12], b3 = V[13], c3 = V[14], d3 = V[15];
    const see = (A, o) => a0 * A[o + q0] + b0 * A[o + q1] + c0 * A[o + q2] + d0 >= 0 && a1 * A[o + q3] + b1 * A[o + q4] + c1 * A[o + q5] + d1 >= 0 && a2 * A[o + q6] + b2 * A[o + q7] + c2 * A[o + q8] + d2 >= 0 && a3 * A[o + q9] + b3 * A[o + q10] + c3 * A[o + q11] + d3 >= 0;
    const r1 = Math.ceil(to / RUN); for (let r = Math.floor(from / RUN); r < r1;) { const s = r / SET | 0, e = Math.min(r1, (s + 1) * SET); if (!see(S, s * 6)) { r = e; continue; }
      for (; r < e; r++) if (see(B, r * 6)) { const a = Math.max(from, r * RUN), b = Math.min(to, (r + 1) * RUN); if (n && a - last <= GAP) out[n * 2 - 1] = b - out[n * 2 - 2]; else { out[n * 2] = a; out[n * 2 + 1] = b - a; n++; } last = b; } }
    return n;
  }
  function make(THREE, renderer, o = {}) {
    const gl = renderer.getContext(), known = new WeakMap(), tables = new WeakMap(), whole = renderer.renderBufferDirect, m4 = new THREE.Matrix4(), P = new Float64Array(16), out = [], part = { start: 0, count: 0, materialIndex: 0 }, now = () => performance.now();
    const cv = renderer.domElement, again = () => { ext = gl.getExtension('WEBGL_multi_draw'); }; let ext = null; again(); if (cv) cv.addEventListener('webglcontextrestored', again);   // (asked for again after the phone took the graphics away and gave them back: the one from before draws nothing)
    let counts = new Int32Array(64), offs = new Int32Array(64), Q = [], tm = 0, dead = false; const S = { on: true, meshes: 0, left: 0, sent: 0, whole: 0, turns: 0, ms: 0, given: 0 };
    const arr = a => a.isInterleavedBufferAttribute ? a.data : a, fits = (t, g) => t.g === g.attributes.position && t.x === g.index && (!t.x || t.xv === t.x.version) && (t.how.moves || t.gv === arr(t.g).version);
    const ask = (g, how, was) => { const p = g.attributes.position, times = was ? was.times + 1 : 0, t = { g: p, x: g.index, xv: 0, gv: 0, how, ready: false, times, geo: new WeakRef(g) }; tables.set(g, t); if (times > AGAIN || !p || p.itemSize !== 3) { t.off = true; S.given++; return t; } Q.push(t); if (!tm && !dead) tm = setTimeout(turn, 60); return t; };
    // (begun when its turn comes: its arrays as they stand then. Let go already (js/map3d/models.js letGo): sent whole for good, rather than read back. Its list or its points replaced by others meanwhile: forgotten, and asked for afresh at its next draw)
    function begin(t) { const g = t.geo.deref(); if (!g || t.g !== g.attributes.position || t.x !== g.index) { if (g && tables.get(g) === t) tables.delete(g); return false; } const p = t.g, d = arr(p); if (o.held && (!o.held(d) || (t.x && !o.held(t.x)))) return !(t.off = true); const A = d.array, N = p.normalized ? { Int16Array: 1 / 32767, Uint16Array: 1 / 65535, Int8Array: 1 / 127, Uint8Array: 1 / 255 }[A.constructor.name] : 1; if (!N) return !(t.off = true);
      t.two = !!t.x && t.x.array.BYTES_PER_ELEMENT === 2; t.gv = d.version; t.xv = t.x ? t.x.version : 0; Object.assign(t, { ix: t.x ? t.x.array : null, P: A, st: p.isInterleavedBufferAttribute ? d.stride : 3, of: p.isInterleavedBufferAttribute ? p.offset : 0, k: N, n: t.x ? t.x.count : p.count, i: 0, foot: Infinity }); t.runs = Math.ceil(t.n / RUN); t.B = new Float32Array(t.runs * 6); t.S = new Float32Array(Math.ceil(t.runs / SET) * 6); return true; }
    function turn() { tm = 0; if (dead) return; const t0 = now(), end = t0 + (o.busy && o.busy() ? 1 : 2.5), stop = () => now() >= end; S.turns++;
      while (Q.length && !stop()) { const t = Q[0]; if (!t.B && !begin(t)) { Q.shift(); if (t.off) S.given++; continue; } const g = t.geo.deref(); if (!g || (t.x && t.x.version !== t.xv) || (!t.how.moves && arr(t.g).version !== t.gv)) { Q.shift(); if (g && tables.get(g) === t) ask(g, t.how, t); continue; } if (boxes(t, stop)) { t.ready = true; t.ix = t.P = null; S.meshes++; Q.shift(); } }
      const ms = now() - t0; S.ms += ms; if (o.did) o.did(t0); if (Q.length) tm = setTimeout(turn, 16); }
    renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      const how = S.on && !geometry.isInstancedBufferGeometry && !object.isInstancedMesh && known.get(Array.isArray(object.material) ? object.material[0] : object.material); if (!how) return whole(camera, scene, geometry, material, object, group);
      const ix = geometry.index, all = ix ? ix.count : geometry.attributes.position ? geometry.attributes.position.count : 0, dr = geometry.drawRange; let t = tables.get(geometry); if (!t) { if (all < LEAST) return whole(camera, scene, geometry, material, object, group); t = ask(geometry, how); } else if (t.ready && !fits(t, geometry)) t = ask(geometry, how, t);
      if (!t.ready || material.wireframe) return whole(camera, scene, geometry, material, object, group);
      const from = Math.max(0, dr.start, group ? group.start : 0), to = Math.min(all, dr.start + dr.count, group ? group.start + group.count : Infinity); if (to - from < RUN) return whole(camera, scene, geometry, material, object, group);
      m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(object.matrixWorld); const n = pick(t, sides(m4.elements, 1.004 + val(how.wide), P), from, to, how, out); part.start = n ? out[0] : from; part.count = n ? out[1] : 0; part.materialIndex = group ? group.materialIndex : 0;
      whole(camera, scene, geometry, material, object, part); let sum = 0;   // (none in view: a draw of nothing, so its shader is made ready when it always was)
      if (n > 1) { const info = renderer.info, type = ix ? t.two ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT : 0, z = ix ? (type === gl.UNSIGNED_SHORT ? 2 : 4) : 1;   // (the program, the buffers and every uniform are as the first piece left them; t.two: 16-bit numbers, kept from when the boxes were made, as asking a list the page has let go would read it back from the graphics card)
        if (ext) { if (counts.length < n) { counts = new Int32Array(n * 2); offs = new Int32Array(n * 2); } for (let i = 1; i < n; i++) { offs[i - 1] = out[i * 2] * z; sum += counts[i - 1] = out[i * 2 + 1]; } if (ix) ext.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, type, offs, 0, n - 1); else ext.multiDrawArraysWEBGL(gl.TRIANGLES, offs, 0, counts, 0, n - 1); info.update(sum, gl.TRIANGLES, 1); }
        else for (let i = 1; i < n; i++) { const c = out[i * 2 + 1]; if (ix) gl.drawElements(gl.TRIANGLES, c, type, out[i * 2] * z); else gl.drawArrays(gl.TRIANGLES, out[i * 2], c); info.update(c, gl.TRIANGLES, 1); sum += c; } }
      S.sent += (sum + part.count) / 3; S.left += (to - from - sum - part.count) / 3;
    };
    return { S, know(m, how) { if (m) known.set(m, how); return m; }, waits: g => { const t = tables.get(g); return !!t && !t.ready && !t.off && !dead; }, stale(g) { const t = tables.get(g); if (t && !t.off) { Q = Q.filter(q => q !== t); t.times = Math.max(-1, t.times - 1); ask(g, t.how, t); } }, get busy() { return Q.length > 0; }, stop() { dead = true; if (cv) cv.removeEventListener('webglcontextrestored', again); clearTimeout(tm); Q = []; renderer.renderBufferDirect = whole; } };
  }
  // ---- the order things are drawn in, close in ----
  // three.js draws what is solid material by material, whatever stands before what: downtown a pixel was painted three times over, by the costliest shaders of all. Here, while near() says so, the nearest first, and the ground, which nearly everything stands before, last: what is hidden is then turned away by its depth before its colour is worked out. The picture is the same whatever the order: what lies closer wins. A thing with no sphere of its own, or never left out of a
  // frame (the instanced ones, filled round the view), counts as near; one as large as a city (WIDE) as far. From further off, where little hides anything, three.js's own order: the switching from material to material would cost more
  const WIDE = 40, FAR = 1e6;
  function order(THREE, renderer, camera, near) {
    const v = new THREE.Vector3(), ground = new WeakMap(); let frame = 0, on = false; const land = m => { let q = ground.get(m); if (q === undefined) ground.set(m, q = !!(m.defines && 'PAINT_TERRAIN' in m.defines)); return q; };
    const far = i => { const o = i.object; if (o.m3dAt === frame) return o.m3dFar; o.m3dAt = frame; const s = o.geometry && o.geometry.boundingSphere; let d = 0; if (land(i.material)) return o.m3dFar = FAR; if (s && o.frustumCulled) { d = Math.max(0, v.copy(s.center).applyMatrix4(o.matrixWorld).distanceTo(camera.position) - (s.radius < WIDE / 2 ? 0 : s.radius)); if (s.radius > WIDE) return o.m3dFar = FAR / 2; } return o.m3dFar = d; };
    const sort = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || far(a) - far(b) || a.material.id - b.material.id || a.id - b.id;
    return () => { frame++; const n = near(); if (n !== on) { on = n; renderer.setOpaqueSort(n ? sort : null); } };
  }
  M3D.cut = { make, order, sides, boxes, pick, RUN, SET };
})();
