// Seven by Seven, the 3D map: shaders made ahead of the frame that needs them, and not in the page's own time.
// A graphics card runs a shader only once it has been made for that card, in two parts: it is translated, and then, at the first thing drawn with it, fitted to how it is drawn (to what kind of picture, how much of it is seen through). Browsers and phones keep what they
// have made, so a map opened before opens at once. But the first time after an update that changed the shaders nothing is kept, and three.js waits for each new one in the middle of the frame that first draws with it: the page stood still for one after the
// other, on the owner's iPhone for 3.2 s before the first picture and for up to 1.4 s at a time after it, the worst of it where the sharp picture at rest comes on and each is fitted once more. Here both parts are done elsewhere: all of them are handed over at once and
// translated by the card's own threads side by side, and each is then drawn with once, into a picture of 8 by 8 pixels nobody sees, by a worker with a WebGL context of its own (WORK), from which the map's own context has it for nothing. The page asks now and then
// how far they are, stays free meanwhile, and draws when they are done; what joins the map later joins when its own are. The same shaders, the same picture.
// Where a browser cannot be asked without waiting (no KHR_parallel_shader_compile) none of this; where it gives a worker no WebGL, only the first part. js/map3d.js: ?m3d-ahead=old (or m3d-fast=old): each in the frame that first draws with it, as before.
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, EVERY = 12, MOST = 15000, IDLE = 20000, BREATH = 24, SILENT = 1500, STUCK = 5000;   // (EVERY: ms between two looks; MOST: after so long the frame is drawn whatever is still out, and waits for it as it used to; IDLE: so long with nothing to make, and the worker is let go with its context; BREATH: ms between two jobs once the map is on the screen; SILENT, STUCK: a worker that has not answered at all, or not finished a job, for so long is given up)

  // ---- in the worker: one shader after the other, each drawn with once the way it will be drawn in the map ----
  // a job: { id, vs, fs, at: { name: [numbers to a point, type, normalized, whole numbers, bytes from one to the next, offset, instances to each] }, mode, to: [picture, samples, depth], blend: null or the four factors and two sums, a2c }
  const WORK = function () {
    let gl = null; const sets = {}, made = new Map(); let buf = null;
    const target = to => { const k = to.join(); if (k in sets) return sets[k]; if (to[0] === 'canvas') return sets[k] = null; const fb = gl.createFramebuffer(), F = { rgba: gl.RGBA8, rg: gl.RG8, r: gl.R8 }[to[0]]; gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      const part = (at, f) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); if (to[1]) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, to[1], f, 8, 8); else gl.renderbufferStorage(gl.RENDERBUFFER, f, 8, 8); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); };
      part(gl.COLOR_ATTACHMENT0, F); if (to[2]) part(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24); return sets[k] = fb; };
    const program = j => { const k = j.vs + '\u0000' + j.fs; let p = made.get(k); if (p) return p; p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, j.vs], [gl.FRAGMENT_SHADER, j.fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); gl.deleteShader(h); } if (j.p0) gl.bindAttribLocation(p, 0, j.p0); gl.linkProgram(p); made.set(k, p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return p; gl.useProgram(p); let u = 0; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), kinds = [gl.SAMPLER_2D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_ARRAY, gl.INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_2D]; if (kinds.includes(a.type)) gl.uniform1iv(gl.getUniformLocation(p, a.name), Array.from({ length: a.size }, () => u++)); } return p; };   // (pictures of two kinds may not share a place, so each has its own)
    const run = j => { const p = program(j); gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, target(j.to)); if (!buf) { buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW); }
      const on = []; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0; i < n; i++) { const a = gl.getActiveAttrib(p, i), q = j.at[a.name], l = gl.getAttribLocation(p, a.name); if (!q || l < 0) continue; const rows = a.type === gl.FLOAT_MAT4 ? 4 : 1; for (let r = 0; r < rows; r++) { gl.enableVertexAttribArray(l + r); on.push(l + r); if (q[3]) gl.vertexAttribIPointer(l + r, q[0], q[1], q[4], q[5]); else gl.vertexAttribPointer(l + r, rows > 1 ? 4 : q[0], q[1], q[2], q[4], q[5] + 16 * r); gl.vertexAttribDivisor(l + r, q[6]); } }
      gl.enable(gl.DEPTH_TEST); if (j.blend) { gl.enable(gl.BLEND); gl.blendFuncSeparate(...j.blend.slice(0, 4)); gl.blendEquationSeparate(j.blend[4], j.blend[5]); } else gl.disable(gl.BLEND); if (j.a2c) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.drawArraysInstanced(j.mode, 0, 3, 1); gl.getError(); for (const l of on) { gl.disableVertexAttribArray(l); gl.vertexAttribDivisor(l, 0); } };   // (getError: asked so as to be told when it is done)
    onmessage = e => { const j = e.data; if (j.open) { try { gl = new OffscreenCanvas(8, 8).getContext('webgl2', j.open); } catch (x) {} postMessage({ open: !!gl }); return; } const t = performance.now(); try { run(j); } catch (x) {} postMessage({ id: j.id, ms: performance.now() - t }); };
  };

  // which of a material's shaders a thing asks for: by what of the thing itself goes into it (three.js getParameters), and the side it is drawn from
  const kind = (m, ob) => { const c = m.vertexColors && ob.geometry && ob.geometry.attributes.color; return (ob.isInstancedMesh ? 1 : 0) + (ob.instanceColor ? 2 : 0) + (c && c.itemSize === 4 ? 4 : 0) + 8 * m.side; };
  // how the numbers of a thing's points lie in the card's memory (at, above), as three.js binds them. held(a): the page still has them (js/map3d/models.js letGo: a list let go is not asked, that would read it back)
  const TYPE = { Float32Array: 5126, Int8Array: 5120, Uint8Array: 5121, Uint8ClampedArray: 5121, Int16Array: 5122, Uint16Array: 5123, Int32Array: 5124, Uint32Array: 5125 };
  function layout(ob, held) {
    const at = {}, g = ob.geometry, one = (n, a, inst) => { const d = a.isInterleavedBufferAttribute ? a.data : a; if (held && !held(d)) return; const A = d.array, t = A && TYPE[A.constructor.name]; if (!t) return; const b = A.BYTES_PER_ELEMENT, every = d.isInstancedInterleavedBuffer || a.isInstancedBufferAttribute ? d.meshPerAttribute || 1 : 0; at[n] = [a.itemSize, t, !!a.normalized, t === 5124 || t === 5125 || a.gpuType === 1013, d !== a ? d.stride * b : inst ? a.itemSize * b : 0, d !== a ? a.offset * b : 0, every]; };
    for (const n in g.attributes) one(n, g.attributes[n]); if (ob.isInstancedMesh && ob.instanceMatrix) one('instanceMatrix', ob.instanceMatrix, true); if (ob.instanceColor) one('instanceColor', ob.instanceColor); return at;
  }
  // how a material is laid over what is there, in WebGL's own numbers, as three.js sets it (WebGLState setBlending): null, it covers it
  const FACTOR = { 200: 0, 201: 1, 202: 768, 203: 769, 204: 770, 205: 771, 206: 772, 207: 773, 208: 774, 209: 775, 210: 776 }, SUM = { 100: 32774, 101: 32778, 102: 32779, 103: 32775, 104: 32776 };
  function blend(m) {
    if (m.blending === 0 || (m.blending === 1 && !m.transparent)) return null; const A = 32774, pm = m.premultipliedAlpha;
    if (m.blending === 5) { const s = FACTOR[m.blendSrc], d = FACTOR[m.blendDst], q = SUM[m.blendEquation]; return [s, d, m.blendSrcAlpha == null ? s : FACTOR[m.blendSrcAlpha], m.blendDstAlpha == null ? d : FACTOR[m.blendDstAlpha], q, m.blendEquationAlpha == null ? q : SUM[m.blendEquationAlpha]]; }
    return { 1: pm ? [1, 771, 1, 771, A, A] : [770, 771, 1, 771, A, A], 2: pm ? [1, 1, 1, 1, A, A] : [770, 1, 770, 1, A, A], 3: [0, 769, 0, 1, A, A], 4: pm ? [0, 768, 0, 770, A, A] : [0, 768, 0, 768, A, A] }[m.blending] || null;
  }

  // make(THREE, renderer, scene, camera, o): o.ready(): something that was waited for is done; o.to(shade): the pictures the map's things are drawn into, the first first, a later one (the sharp picture at rest) when there is time; o.held(list); o.did(): a job was done, so that the frames round it are not judged; o.busy(): 2 while the map moves, 1 while something is being made, 0; o.sharp(): the later picture is the one on the screen. null where the browser cannot be asked without waiting
  function make(THREE, renderer, scene, camera, o) {
    const gl = renderer.getContext(); if (!gl.getExtension('KHR_parallel_shader_compile')) return null;
    const FLIP = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }, now = () => performance.now();
    const S = { asked: 0, early: 0, ms: 0, first: 0, late: 0, gaveUp: 0, fitted: 0, fitMs: 0, most: 0, worker: '' }, made = new WeakMap(), text = new WeakMap(), out = new Set(); let depth = null, tm = 0, waits = [], state = 0, dead = false;
    // (made: material -> the kinds asked for; text: a program -> its two texts; out: those still on their way; depth: three.js's own material for the shadows, met in first; state: 0 before the first frame, 1 its shaders on their way, 2 done)
    // ---- the worker, begun at once, so that it is there when the first ones are translated, and let go when there has been nothing for it for a while ----
    // (one job at a time, and nothing asked of the card by the page while one is under way: a browser works off all its pages' WebGL in one line, so a question would wait for the job. The map puts its frame off so long too: under, then. Only while the map is still being built, when the page asks the card for nothing, are they given all together)
    let W = null, can = true, up = false, quiet = 0, seen = 0, jobs = [], id = 0, idle = 0, after = 0, thens = []; const under = new Map(), fits = new Map();   // (up: it has answered; quiet: for how long nothing has been heard of it, ms, a stretch in which the page itself was busy counted as 60; seen: the last look; under: what is under way, by its number; after: the next not before then, so that a frame of the map comes between two (and one drawn outside a screen refresh is on the screen first: breath); fits: what has been fitted, by its key: true, or, until it is, the job for it: another material may ask for the very same, and then waits for that one job)
    const turn = (rank, later) => later ? rank < 2 ? 1.5 : 2.5 : rank;
    const free = () => { clearTimeout(idle); idle = 0; if (W) W.terminate(); W = null; up = false; }, ended = id => { const l = id == null ? [...under.values()] : [under.get(id)]; if (id == null) under.clear(); else under.delete(id); for (const j of l) if (j) j.end(id != null); if (l.length && o.did) o.did(); if (under.size) return; after = now() + (state === 2 ? BREATH : 0); for (const f of thens.splice(0)) f(); };
    const noWorker = why => { can = false; S.worker = why; free(); for (const j of jobs.splice(0)) j.end(false); ended(); look(); };
    function open() { if (W || !can || dead) return; try { if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') throw 0; const u = URL.createObjectURL(new Blob(['(' + WORK + ')()'], { type: 'text/javascript' })); W = new Worker(u); quiet = 0; URL.revokeObjectURL(u); } catch (e) { return noWorker('none here'); }
      W.onerror = () => noWorker('stopped'); W.onmessage = e => { const d = e.data; if ('open' in d) { if (!d.open) return noWorker('no WebGL in it'); S.worker = 'yes'; up = true; return look(); } quiet = 0; S.fitted++; S.fitMs += d.ms; S.most = Math.max(S.most, d.ms); ended(d.id); if (!under.size) look(); };
      const a = gl.getContextAttributes() || {}; W.postMessage({ open: { alpha: a.alpha, depth: a.depth, stencil: a.stencil, antialias: a.antialias, premultipliedAlpha: a.premultipliedAlpha } }); }
    // the next job, by its turn: 0 the first frame's, 1 what waits to join the map, 1.5 the later pictures' of those (with the map at rest), 2 and 2.5 what may never be drawn (with nothing else to do: o.busy)
    function give() {
      if (!up || under.size) return; if (!jobs.length) { if (!idle) idle = setTimeout(free, IDLE); return; } if (now() < after) return; const q = state < 2 ? 0 : o.busy ? o.busy() : 0;
      while (jobs.length) { let k = 0; for (let i = 1; i < jobs.length; i++) if (jobs[i].rank < jobs[k].rank) k = i; const r = jobs[k].rank; if (r >= 2 ? q > 0 : r > 1 && q > 1) return; if (under.size && (state || r >= 1)) return; const j = jobs.splice(k, 1)[0]; under.set(j.job.id, j); quiet = 0; W.postMessage(j.job); }
    }
    // an entry's shader translated: fitted to each picture it is drawn into. e.left: how many it must still have to be drawn with, e.more: how many for the later pictures
    // (a job's who: the entries that wait for it, each with which of the two it counts in; end(yes): done, or given up. open may find that there is no worker any more, and then has gone through what is out already, this entry too)
    function fit(e) { const t = text.get(e.p.program); if (!can || !t || !e.at || e.bare) return; open(); if (!can || !e.p) return; clearTimeout(idle); idle = 0; e.to.forEach((to, i) => { const job = { vs: t[0], fs: t[1], p0: t[2], at: e.at, mode: e.mode, to, blend: e.blend, a2c: e.a2c }, key = e.p.id + JSON.stringify([job.at, job.mode, to, job.blend, job.a2c]), f = i ? 'more' : 'left', rank = turn(e.rank, i), was = fits.get(key); if (was === true) return; e[f]++; if (was) { was.who.push([e, f]); was.rank = Math.min(was.rank, rank); return; }
      job.id = ++id; const who = [[e, f]], j = { job, who, rank, end(yes) { if (yes) fits.set(key, true); else fits.delete(key); for (const [w, n] of who) w[n]--; } }; fits.set(key, j); jobs.push(j); }); }
    // where an entry is: translated (then its names are asked for, which three.js would do in the frame: one entry a turn), then fitted
    function step(e) { if (e.ok) { if (!e.more) { out.delete(e); e.p = null; } return false; } if (!e.linked) { let r = true; try { r = !e.p || e.p.isReady(); } catch (x) {} if (!r) return false; e.linked = true; if (e.p) fit(e); return true; } if (!e.named) { e.named = true; try { if (e.p) { e.p.getUniforms(); e.p.getAttributes(); } } catch (x) {} } if (!e.left) { e.ok = true; if (!e.more) { out.delete(e); e.p = null; } return true; } return false; }
    // one that is still not translated after MOST never will be (its material was thrown away meanwhile, say): counted as done, so that neither the sharp picture nor the clock waits for it. (One that is translated is not held to that: its jobs wait while the map moves, and a worker that hangs is given up by itself)
    const gone = e => { if (e.linked || now() - e.born < MOST) return false; S.gaveUp++; e.linked = e.named = e.ok = true; out.delete(e); e.p = null; return true; };
    const joins = e => e.ok && (!e.more || state < 2 || !(o.sharp && o.sharp()));   // (it may be drawn: with the sharp picture on the screen, only once it is fitted to that too)
    // what a thing's points have that no thing asked for so far with this shader had (e.has: those names). One made only so that its material's shader is asked for ahead has no points, or only their places; how they lie is part of the fitting, so when a thing comes that has more of it, it is asked for afresh: translated already, then fitted to that one. With no points at all it is translated only (e.bare)
    const more = (e, ob) => { try { for (const n in ob.geometry.attributes) if (!(n in e.has)) return Object.keys(layout(ob, o.held)).some(q => !(q in e.has)); } catch (x) {} return false; };
    // a program's two texts: src, as they were just handed to the card; or, where it was made without us (a renderer.compile of the map's own, a frame), read back from it, once. null: not to be had, and it is not fitted
    const words = (p, src, m) => { let l = src; if (l.length !== 2) try { const h = gl.getAttachedShaders(p) || []; l = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(k => { const s = h.find(q => gl.getShaderParameter(q, gl.SHADER_TYPE) === k); return s ? gl.getShaderSource(s) : ''; }); } catch (x) { return null; } return l[0] && l[1] ? [l[0], l[1], m.index0AttributeName || ''] : null; };
    // one shader of a material handed over, once: m as the thing ob is drawn with it, from the side it is drawn from now. how.shade: in the shadows' own pass, which has no fog; how.scene, how.camera: another scene's than the map's; how.to: into which pictures; how.rank: how soon (0: the first frame)
    function ask(m, ob, how = {}) {
      let l = made.get(m); if (!l) made.set(m, l = new Map()); const k = kind(m, ob), rank = how.rank == null ? 1 : how.rank; let e = l.get(k); if (e && !more(e, ob)) { if (rank < e.rank) { e.rank = rank; for (const j of jobs) for (const [w, f] of j.who) if (w === e) j.rank = Math.min(j.rank, turn(rank, f === 'more')); } return e; }
      const t0 = now(), sc = how.scene || scene, fog = sc.fog, shade = how.shade || !!m.isMeshDepthMaterial, had = e ? e.has : {}; l.set(k, e = { ok: false, linked: false, named: false, left: 0, more: 0, p: null, rank, born: now(), at: null, has: had, bare: false, mode: ob.isPoints ? 0 : ob.isLineSegments ? 1 : ob.isLine ? 3 : 4, to: how.to || o.to(shade), blend: blend(m), a2c: !!m.alphaToCoverage }); S.asked++;
      const one = Object.create(ob, { material: { value: m } }), two = m.forceSinglePass, src = [], ss = gl.shaderSource; if (shade) sc.fog = null; m.forceSinglePass = true;   // (one: this material alone, its side as it stands; src: the two texts, as three.js hands them to the card)
      gl.shaderSource = (s, t) => { src.push(t); return ss.call(gl, s, t); };
      try { renderer.compile({ traverse: f => f(one), traverseVisible() {} }, how.camera || camera, sc); e.p = renderer.properties.get(m).currentProgram || null; } catch (x) {} finally { delete gl.shaderSource; m.forceSinglePass = two; if (shade) sc.fog = fog; }
      if (e.p) { if (!text.has(e.p.program)) text.set(e.p.program, words(e.p.program, src, m)); try { e.at = layout(ob, o.held); e.has = Object.assign({}, had, e.at); e.bare = !Object.keys(e.at).some(n => n !== 'instanceMatrix' && n !== 'instanceColor'); } catch (x) {} } out.add(e); S.ms += now() - t0; later(); return e;
    }
    const sided = (m, side, f) => { const s = m.side; m.side = side; try { return f(); } finally { m.side = s; } };
    // all a thing needs to be drawn, and to throw its shadow
    function of(ob, rank) {
      const l = []; if (!ob || !ob.material || !ob.geometry) return l;
      for (const m of [].concat(ob.material)) { if (!m) continue;
        if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) for (const s of [THREE.BackSide, THREE.FrontSide]) l.push(sided(m, s, () => ask(m, ob, { rank }))); else l.push(ask(m, ob, { rank }));   // (three.js draws such a one twice, its back and then its front)
        const d = ob.castShadow && ob.isMesh ? ob.customDepthMaterial || depth : null; if (d && !m.alphaTest) l.push(sided(d, m.shadowSide != null ? m.shadowSide : FLIP[m.side], () => ask(d, ob, { shade: true, rank }))); }
      return l;
    }
    function look() {
      clearTimeout(tm); tm = 0; if (dead) return; const t0 = now(); let any = false; quiet += Math.min(60, t0 - seen); seen = t0; if (W && (up ? under.size > 0 && quiet > STUCK : quiet > SILENT)) return noWorker(up ? 'too slow' : 'no answer');   // (a worker that hangs holds nothing up: on without it)
      if (!under.size) for (const e of [...out]) { if (step(e) || gone(e)) any = true; if (state && now() - t0 > 4) break; }   // (a few at a time)
      const t = now(); waits = waits.filter(w => { const late = t - w.t >= MOST; if (!late && !w.l.every(joins)) return true; if (late) S.late++; w.f(); return false; });
      give(); if (any && o.ready) o.ready(); if (out.size || waits.length || jobs.length || under.size) later();
    }
    function later() { if (!tm && !dead) tm = setTimeout(look, state === 2 && !waits.length && !under.size ? EVERY * 5 : EVERY); }
    // the things in obs may join the map: all they need is done. What is not asked for yet is asked for now
    const has = obs => { let ok = true; for (const ob of obs) for (const e of of(ob)) if (!joins(e) && now() - (e.t = e.t || now()) < MOST) ok = false; return ok; };
    const when = (obs, f) => { const l = obs.flatMap(ob => of(ob)); if (l.every(joins)) return void f(); waits.push({ l, f, t: now() }); later(); };
    // before there is a first frame, as the map is being built: what is in the scene so far, so that its shaders are made while the rest of it is built; and the last stage's own (more, as below)
    function early(more) { if (state) return; for (const [m, ob, how] of more || []) ask(m, ob, Object.assign({ rank: 0.5 }, how)); const n = S.asked; scene.traverseVisible(ob => { of(ob, 0.5); }); S.early += S.asked - n; }
    // the first frame: gone through as it will be drawn, with nothing drawn, so that what it needs is known to the last shadow; and the last stage's own (more: [material, thing, how]). True when it may be drawn
    function first(more) {
      if (state) return state === 2; const list = [], draw = renderer.renderBufferDirect, need = renderer.shadowMap.needsUpdate, rt = renderer.getRenderTarget(), nil = new THREE.WebGLRenderTarget(1, 1), t0 = now(); state = 1;
      renderer.renderBufferDirect = (cam, sc, g, m, ob) => { if (!sc && !ob.customDepthMaterial) depth = m; list.push([m, ob, !sc, m.side]); };
      try { renderer.setRenderTarget(nil); renderer.render(scene, camera); } finally { renderer.renderBufferDirect = draw; renderer.setRenderTarget(rt); renderer.shadowMap.needsUpdate = need; nil.dispose(); }
      S.new = -S.asked; const l = list.map(([m, ob, shade, side]) => sided(m, side, () => ask(m, ob, { shade, rank: 0 }))).concat((more || []).map(([m, ob, how]) => ask(m, ob, Object.assign({ rank: 0 }, how))));
      S.new += S.asked; waits.push({ l, f() { state = 2; S.first = now() - t0; after = now() + 4 * BREATH; if (o.ready) o.ready(); }, t: t0 }); later(); return false;
    }
    open();
    return { S, ask, has, when, first, early, ahead(ob) { of(ob, 2); }, get waiting() { return state === 1; }, get out() { return out.size; }, get under() { return under.size > 0; }, breath() { after = Math.max(after, now() + BREATH); }, then(f) { if (under.size) thens.push(f); else f(); }, sharp: () => { for (const e of out) if (e.rank < 2 && !(e.ok && !e.more)) return false; return true; }, stop() { dead = true; clearTimeout(tm); waits = []; out.clear(); jobs = []; free(); } };
  }
  M3D.ahead = { make, kind, layout, blend, WORK };
})();
