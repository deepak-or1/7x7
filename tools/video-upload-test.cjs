'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

function load(name, env) {
  const window = {};
  vm.runInNewContext(readFileSync(__dirname + '/../js/' + name + '.js', 'utf8'), { window, ...env });
  return window;
}

function preview() {
  let timeout, draws = 0, released = 0;
  const video = { duration: 9, videoWidth: 1920, videoHeight: 1080, readyState: 1, setAttribute() {}, removeAttribute() {}, load() {} };
  const canvas = { getContext: () => ({ drawImage() { draws++; } }) };
  const { Video } = load('video', {
    document: { createElement: tag => tag === 'video' ? video : canvas },
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() { released++; } },
    setTimeout: fn => { timeout = fn; }, clearTimeout() { timeout = null; }
  });
  return { video, result: Video.still({}), expire: () => timeout(), check(n) {
    assert.equal(timeout, null);
    assert.equal(draws, n);
    assert.equal(released, 1);
    assert.equal(video.onloadedmetadata, null);
  } };
}

test('metadata alone starts a seek even if the phone withholds loadeddata', async () => {
  const p = preview();
  p.video.onloadedmetadata();
  assert.equal(p.video.currentTime, 0.5);
  p.video.readyState = 2;
  p.video.onseeked();
  assert.equal((await p.result).dur, 9);
  p.check(1);
});

test('a playable frame can finish the preview without a seeked event', async () => {
  const p = preview();
  p.video.onloadedmetadata();
  p.video.readyState = 3;
  p.video.oncanplay();
  assert.equal((await p.result).w, 1920);
  p.check(1);
});

test('no frame fails cleanly without creating a blank image', async () => {
  const p = preview();
  p.video.onloadedmetadata();
  p.expire();
  await assert.rejects(p.result, /could not be read/);
  p.check(0);
});

test('a recording with unknown duration still probes its end before seeking', async () => {
  const p = preview();
  p.video.duration = Infinity;
  p.video.onloadedmetadata();
  p.video.readyState = 2;
  p.video.onloadeddata();
  assert.equal(p.video.currentTime, 1e9);
  p.video.duration = 1.2;
  p.video.onseeked();
  assert.ok(Math.abs(p.video.currentTime - 0.4) < 1e-6);
  p.video.onseeked();
  assert.equal((await p.result).dur, 1.2);
  p.check(1);
});

test('background tabs release road and feed streams and reconnect once when visible', () => {
  const document = new EventTarget(), streams = [];
  class EventSource extends EventTarget {
    constructor() { super(); streams.push(this); }
    close() { this.closed = true; }
  }
  const { Sync } = load('sync', { document, EventSource, setTimeout, clearTimeout });
  let events = 0;
  const show = visible => { document.hidden = !visible; document.dispatchEvent(new Event('visibilitychange')); };
  const stops = [Sync.events('test'), Sync.roads('test')].map(api => api.watch(() => events++));
  assert.equal(streams.length, 2);
  show(false);
  assert.ok(streams.every(s => s.closed));
  show(true); show(true);
  assert.equal(streams.length, 4);
  streams.forEach(s => s.dispatchEvent(new Event('put')));
  assert.equal(events, 2);
  stops.forEach(stop => stop());
  show(false); show(true);
  assert.equal(streams.length, 4);
  assert.ok(streams.every(s => s.closed));
});

function movie(handler, fastStart = false) {
  function box(type, ...children) {
    const body = Buffer.concat(children), header = Buffer.alloc(8);
    header.writeUInt32BE(body.length + 8);
    header.write(type, 4);
    return Buffer.concat([header, body]);
  }
  const header = Buffer.alloc(20);
  header.writeUInt32BE(1000, 12);
  header.writeUInt32BE(17000, 16);
  const track = box('trak', box('mdia', box('hdlr', Buffer.alloc(8), Buffer.from(handler))));
  const info = box('moov', box('mvhd', header), track);
  const data = box('mdat', Buffer.alloc(128));
  return new Blob([box('ftyp', Buffer.from('qt  ')), ...(fastStart ? [info, data] : [data, info])]);
}

test('a MOV or fast-start MP4 with a video track can be saved without decoding a frame', async () => {
  const { Video } = load('video', { TextDecoder });
  for (const fastStart of [false, true]) {
    const meta = await Video.meta(movie('vide', fastStart), true);
    assert.equal(meta.dur, 17);
  }
});

test('preview fallback rejects audio-only, truncated, missing media and invalid files', async () => {
  const { Video } = load('video', { TextDecoder });
  const file = movie('vide', true);
  assert.equal((await Video.meta(movie('soun'))).dur, 17);
  for (const bad of [movie('soun'), file.slice(0, -1), file.slice(0, -136), new Blob(['invalid media'])]) {
    assert.equal(await Video.meta(bad, true), null);
  }
});

function savedVideo(pixel) {
  const window = {}, document = {
    querySelectorAll: () => [],
    createElement: () => ({
      getContext: () => ({ fillRect() {}, drawImage() {}, getImageData: () => ({ data: pixel }) }),
      toDataURL() { return 'data:image/jpeg;base64,frame' + this.width; }
    })
  };
  const code = readFileSync(__dirname + '/../js/photos.js', 'utf8');
  vm.runInNewContext(code.replace('MAX, init, block, cover, mount,', 'watchCover, MAX, init, block, cover, mount,'), { window, document });
  const { Photos } = window, video = Object.assign(new EventTarget(), { currentTime: 1, readyState: 3, videoWidth: 1080, videoHeight: 1920 });
  const rec = { d: 'data:image/jpeg;base64,original', w: 480, h: 320, v: { dur: 17, type: 'video/quicktime', size: 1234 } };
  Photos.prime('road', { p: rec }, { p: rec });
  const stop = Photos.watchCover(video, 'road', 'p', { complete: true, naturalWidth: 480, naturalHeight: 320 });
  return { Photos, stop, play: () => video.dispatchEvent(new Event('timeupdate')) };
}

test('a saved blue video cover becomes a poster and pin once, with no new upload', async () => {
  const { Photos, play } = savedVideo([52, 69, 86, 255]);
  const rev = Photos.rev;
  play(); play();
  const [p] = await Photos.list('road');
  assert.equal(Photos.rev, rev + 1);
  assert.equal(p.id, 'p');
  assert.equal(p.v.dur, 17);
  assert.equal(p.d, 'data:image/jpeg;base64,frame540');
  assert.equal(p.t, 'data:image/jpeg;base64,frame270');
});

test('a real still of the same size and a slide left before playback stay unchanged', async () => {
  for (const real of [false, true]) {
    const { Photos, play, stop } = savedVideo(real ? [200, 69, 86, 255] : [52, 69, 86, 255]);
    if (!real) stop();
    const rev = Photos.rev;
    play();
    assert.equal(Photos.rev, rev);
  }
});
