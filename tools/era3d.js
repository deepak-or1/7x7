#!/usr/bin/env node
// Makes js/map3d/era.js: how old each real building of the 3D map is, how many floors it has and what it is for, from public city records.
//
//   node tools/era3d.js --raw <dir>
//
// --raw: where the records' pages live (<dir>/<source>/<area>-<page>.json). A page is asked for only when its file is missing, so a
// second run needs no network (delete the folder to ask again for a newer year). The answers are treated as untrusted data: size limit, JSON
// (or a spreadsheet's own XML) only, type checks on every field used, nothing in them is ever run. One request at a time; the run stops at the
// first refusal, and the next one goes on from there. Keep the folder outside the repository (some pages hold names and addresses): only the
// packed letters below go in.
//
// Three steps, kept apart so an area with records of another kind needs sources and a join of its own and nothing else:
//   fetch   a source (SOURCES) gives an area's records, each at a point { lon, lat } or with a shape { rings }, and what it knows of year, floors
//           and use: 0 for what is not known, use a number of USES
//   join    the records are put on the outlines of js/map3d/buildings.js by where they stand, and each outline gets one age, use and floor count
//   pack    two characters an outline, in the order of the area's outlines
//
// sf-core  the dense core of San Francisco: the Assessor Historical Secured Property Tax Rolls (DataSF wv5m-vpq2, public domain, PDDL), the
//          latest roll year, one row a parcel (so hundreds for a building of condominiums).
// sf       the tall buildings of the rest of the city: the same roll, asked only round their outlines; then, for an outline those points give no
//          year, the parcel it stands on (DataSF acdm-wktn, PDDL) and that parcel's own row of the roll.
// oakland  uses: Alameda County's parcels (no licence stated); floors: the City of Oakland's building footprints, drawn from pictures of 2002 and
//          2003 (no licence stated); years: the California Energy Commission's benchmarking files of 2022 to 2025, large buildings only (free to
//          use but not for profit, and the Commission must be credited: it is, in the app's Settings). The State Parks' directory of historic
//          buildings has more years, but its terms forbid fetching it by a program: it is not used in any form.
// vegas    years and uses: the City of Las Vegas's copy of the Clark County Assessor's parcels; floors: Clark County's points of hotels and other
//          places to visit (a disclaimer each, no licence stated).
// What is not believed: a year no such building could have (OLDEST and impossible below, and over TALL_LV on the Strip), a floor count that does
// not fit the drawn height (fits), and over 40 m the rows that are of a lower building than the one that stands there (join).
// js/map3d/buildings.js must be made first; run this again after it changes (real.js leaves a list made for other outlines unused). No packages.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), https = require('https');
const root = path.join(__dirname, '..');

const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const RAW = arg('--raw');
if (!RAW) { console.error('usage: node tools/era3d.js --raw <dir>'); process.exit(2); }

const USES = ['none', 'office', 'retail', 'residential', 'hotel', 'industrial', 'civic'], ERAS = ['none', 'to 1929', '1930-59', '1960-84', '1985-99', '2000 on'];
const eraOf = y => !y ? 0 : y < 1930 ? 1 : y < 1960 ? 2 : y < 1985 ? 3 : y < 2000 ? 4 : 5;
const OLDEST = 1850, THIS_YEAR = new Date().getFullYear();

// ---------- fetching (each page once, kept on disk) ----------
const MAX_BODY = 60 << 20, stats = { asked: 0, bytes: 0, fromDisk: 0 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 120000, headers: { 'User-Agent': 'map-data-fetch/1.0', Accept: 'application/json' } }, res => {
      const parts = []; let n = 0;
      res.on('data', d => { n += d.length; if (n > MAX_BODY) { req.destroy(new Error('answer over size limit')); return; } parts.push(d); });
      res.on('end', () => resolve({ status: res.statusCode, type: String(res.headers['content-type'] || ''), body: Buffer.concat(parts) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}
const listOf = buf => { const j = JSON.parse(buf.toString('utf8')); if (!Array.isArray(j)) throw new Error('the answer is not a list'); return j; };
async function page(file, url, read = listOf, type = /json/) {
  if (fs.existsSync(file)) { stats.fromDisk++; return read(fs.readFileSync(file)); }
  if (stats.asked) await sleep(1000);   // be polite between requests
  stats.asked++;
  const r = await get(url); stats.bytes += r.body.length;
  if (r.status !== 200 || !type.test(r.type)) throw new Error(`refused: HTTP ${r.status} ${r.type} ${r.body.toString('utf8', 0, 160).replace(/\s+/g, ' ')}`);
  const j = read(r.body);   // throws before anything is saved
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.part', r.body); fs.renameSync(file + '.part', file);
  console.log(`  fetched ${path.basename(file)}: ${j.length} rows, ${r.body.length} bytes`);
  return j;
}
// an ArcGIS layer inside the area's box, all its pages (it refuses with a 200 and an error in the answer)
const featuresOf = buf => { const j = JSON.parse(buf.toString('utf8')); if (!j || !Array.isArray(j.features)) throw new Error('refused, or no features: ' + JSON.stringify(j && j.error || null).slice(0, 160)); return Object.assign(j.features, { more: j.exceededTransferLimit === true }); };
async function layer(area, name, url, fields, order) {
  const out = []; for (let k = 0; ; k++) { if (k > 200) throw new Error('too many pages');
    const l = await page(path.join(RAW, name, `${area.name}-${String(k).padStart(3, '0')}.json`), url + '/query?' + new URLSearchParams({ f: 'json', where: '1=1', geometry: area.box.join(','), geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects',
      outFields: fields, returnGeometry: true, outSR: 4326, geometryPrecision: 6, orderByFields: order, resultOffset: out.length, resultRecordCount: 2000 }), featuresOf);
    for (const f of l) out.push({ a: f && f.attributes || {}, g: f && f.geometry || {} }); if (!l.length || !l.more) return out; }
}
// a spreadsheet's first sheet, its rows each { column's letters: text }. (An .xlsx is a zip of XML files: the list at the zip's end says where each one is)
function sheetOf(buf) {
  const files = {}; let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error('not a spreadsheet');
  for (let n = buf.readUInt16LE(e + 10), p = buf.readUInt32LE(e + 16); n > 0; n--) { if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('the spreadsheet is not whole'); const a = buf.readUInt16LE(p + 28);
    files[buf.toString('utf8', p + 46, p + 46 + a)] = { packed: buf.readUInt16LE(p + 10) !== 0, size: buf.readUInt32LE(p + 20), at: buf.readUInt32LE(p + 42) }; p += 46 + a + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32); }
  const open = name => { const f = files[name]; if (!f) return ''; const from = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28), b = buf.subarray(from, from + f.size); return (f.packed ? zlib.inflateRawSync(b, { maxOutputLength: 200 << 20 }) : b).toString('utf8'); };
  const each = (s, tag) => { const out = []; for (let p = 0; (p = s.indexOf('<' + tag, p)) >= 0;) { if (!/^[\s/>]$/.test(s.charAt(p + tag.length + 1))) { p += tag.length + 1; continue; }   // (what each of a tag holds. Walked once, end to end: a pattern would look for a missing close again from every tag)
    const a = s.indexOf('>', p), z = a < 0 || s[a - 1] === '/' ? a : s.indexOf(`</${tag}>`, a); if (z < 0) throw new Error(`the spreadsheet is not whole: a <${tag}> is never closed`); out.push(s.slice(a + 1, Math.max(z, a + 1))); p = z + 1; } return out; };   // (<si/>, an empty one, counts: the cells name a string by its place)
  const text = s => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const shared = each(open('xl/sharedStrings.xml'), 'si').map(text), first = Object.keys(files).filter(n => n.startsWith('xl/worksheets/sheet')).sort()[0], rows = [];
  for (const r of each(open(first), 'row')) { const d = {}; rows.push(d);
    for (const c of r.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([^]*?)<\/c>)/g)) { const v = /<v>([^]*?)<\/v>/.exec(c[3] || ''), t = /<is>([^]*?)<\/is>/.exec(c[3] || ''); if (v) d[c[1]] = /t="s"/.test(c[2]) ? shared[+v[1]] || '' : v[1]; else if (t) d[c[1]] = text(t[1]); } }
  return rows;
}
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const num = v => { const n = isNum(v) ? v : typeof v === 'string' && /^\s*\d{1,9}(\.\d{1,9})?\s*$/.test(v) ? Number(v) : 0; return n > 0 ? n : 0; }, str = v => typeof v === 'string' ? v.slice(0, 80) : '';
const ringsOf = l => (Array.isArray(l) ? l : []).filter(r => Array.isArray(r) && r.length >= 4 && r.length < 50000 && r.every(q => Array.isArray(q) && isNum(q[0]) && isNum(q[1])));   // (closed rings of [lon, lat])
const polysOf = g => g && g.type === 'MultiPolygon' && Array.isArray(g.coordinates) ? g.coordinates.map(ringsOf).filter(p => p.length) : [];
const parts = (l, n) => { const out = []; for (let i = 0; i < l.length; i += n) out.push(l.slice(i, i + n)); return out; };

// San Francisco: what a parcel is for, from the assessor's own class first (it is finer), then its use. 0 (a lot, a parking stall, not said) is not a building's row
function sfUse(cl, u) {
  if (/vacant|parking lot|parking stall|possessory/i.test(cl)) return 0;
  if (/hotel|motel|timeshare|time share/i.test(cl) && !/residential hotel/i.test(cl)) return 4;
  if (/condo.*(bmr|economic)|^condominium|live\/work|coop|flat|apartment|dwelling|town house|tic bldg|residential hotel|TI Ap/i.test(cl)) return 3;
  if (/church|school|club|fire|hospital|gov|consulate|entertainment|theatre|convalescent/i.test(cl)) return 6;
  if (/office|bank/i.test(cl)) return 1;
  if (/industrial|garage|gas station|warehouse/i.test(cl)) return 5;
  if (/store|shopping|retail/i.test(cl)) return 2;
  return /Residential/.test(u) ? 3 : /Office/.test(u) ? 1 : /Retail/.test(u) ? 2 : /Hotel/.test(u) ? 4 : /Industrial/.test(u) ? 5 : /Government/.test(u) ? 6 : 0;
}
// Alameda County's use codes (its own table, Assessor_Office_Use_Codes, on the parcels' server); vacant land, parking lots and utilities' leases: 0
function alamedaUse(code) {
  const n = /^\d{1,6}$/.test(code) ? +code : 0, a = Math.floor(n / 100), one = (...l) => l.includes(a), from = (p, q) => a >= p && a <= q;
  if ([0, 1166, 6000, 6001].includes(n) || one(4, 5, 8, 9, 10, 30, 40, 50, 57, 58, 59, 70, 83)) return 0;
  if (n === 300 || n === 6100 || from(61, 68) || one(87, 88) || from(96, 99)) return 6;
  if (one(89, 90)) return n === 8901 ? 3 : 4;
  if (from(92, 95)) return 1;
  if (from(11, 29) || from(71, 79) || one(51, 52)) return 3;
  return from(31, 39) || a === 86 ? 2 : from(41, 49) || one(80, 81, 82, 84, 85) ? 5 : 0;
}
// Clark County's land use codes (its Assessor's list): the number before the last three digits
function clarkUse(code) {
  const n = Math.floor(num(code) / 1000), one = (...l) => l.includes(n), from = (p, q) => n >= p && n <= q;
  if (from(110, 170) || one(180, 185, 188, 195, 199)) return 3;
  if (one(178, 179, 310, 311, 312, 320, 321, 325)) return 4;
  if (one(335, 338)) return 1;
  if (from(200, 250) || one(370, 375, 378) || from(610, 630)) return 5;
  if (one(340, 345, 346, 347, 348, 349) || from(400, 470)) return 6;
  return one(300, 330, 350, 355, 358, 359, 360, 365, 380, 395, 399) ? 2 : 0;
}
// the Energy Commission's kinds of property
const cecUse = t => /Multifamily|Senior|Residen/.test(t) ? 3 : /Office|Bank/.test(t) ? 1 : /Hotel/.test(t) ? 4 : /Store|Mall|Retail/.test(t) ? 2 : /Storage|Warehouse|Parking|Data/.test(t) ? 5 : 6;

// the roll: its latest year, and what is read of a row
const ROLL = 'https://data.sf.gov/resource/wv5m-vpq2.json?', ROLL_FIELDS = 'year_property_built,number_of_stories,use_definition,property_class_code_definition';
async function rollYear() { const top = await page(path.join(RAW, 'sf-assessor', 'latest-year.json'), ROLL + new URLSearchParams({ $select: 'max(closed_roll_year) as y' })), year = str(top[0] && top[0].y); if (!/^20\d\d$/.test(year)) throw new Error('the latest roll year is not a year'); return year; }
const rollRow = r => ({ year: num(r.year_property_built), floors: Math.round(num(r.number_of_stories)), use: sfUse(str(r.property_class_code_definition), str(r.use_definition)) });

// (get(area, spans): spans, the box of each of the area's outlines [west, south, east, north], is for a source asked only round them)
const SOURCES = {
  'sf-assessor': { credit: "San Francisco's Assessor Historical Secured Property Tax Rolls (DataSF wv5m-vpq2, public domain, PDDL)", async get(area, spans) {
    const dir = path.join(RAW, 'sf-assessor'), LIMIT = 5000, EDGE = 1e-4, year = await rollYear(), inside = ([w, s, e, n]) => `within_box(the_geom,${n},${w},${s},${e})`;
    const asks = area.box ? [{ file: '', where: inside(area.box) }] : parts(spans, 10).map((l, i) => ({ file: `q${i}-`, where: `(${l.map(([w, s, e, n]) => inside([w - .00046, s - .00036, e + .00046, n + .00036].map(v => v.toFixed(6)))).join(' OR ')})` }));   // (the core whole; elsewhere about 40 m round each outline, ten to a request)
    const [w, s, e, n] = area.box || [-180, -90, 180, 90], out = [], seen = new Set(); let read = 0;
    for (const ask of asks) for (let k = 0; ; k++) { if (k > 200) throw new Error('too many pages');
      const j = await page(path.join(dir, `${area.name}-${year}-${ask.file}${String(k).padStart(3, '0')}.json`), ROLL + new URLSearchParams({ $select: (area.box ? '' : ':id,') + ROLL_FIELDS + ',the_geom', $where: `${ask.where} AND closed_roll_year='${year}'`, $order: ':id', $limit: LIMIT, $offset: k * LIMIT }));
      for (const r of j) { const id = r && str(r[':id']); if (id) { if (seen.has(id)) continue; seen.add(id); }   // (a row near two outlines comes with both)
        read++; const c = r && r.the_geom && r.the_geom.type === 'Point' && r.the_geom.coordinates; if (!Array.isArray(c) || !isNum(c[0]) || !isNum(c[1]) || c[0] < w - EDGE || c[0] > e + EDGE || c[1] < s - EDGE || c[1] > n + EDGE) continue;   // (the server's own box is a hair wider at its sides)
        out.push({ lon: c[0], lat: c[1], ...rollRow(r) }); }
      if (j.length < LIMIT) break; }
    return { list: out, read, of: 'roll year ' + year }; } },
  // the parcels under the outlines, each with its own rows of the roll
  'sf-parcels': { credit: "San Francisco's Parcels, Active and Retired (DataSF acdm-wktn, public domain, PDDL)", async get(area, spans) {
    const lots = new Map(), dir = path.join(RAW, 'sf-parcels'), year = await rollYear(); let read = 0;
    for (const [i, l] of parts(spans, 8).entries()) for (const r of await page(path.join(dir, `${area.name}-${i}.json`), 'https://data.sf.gov/resource/acdm-wktn.json?' + new URLSearchParams({ $select: 'blklot,shape', $order: 'blklot', $limit: 5000,
      $where: `active=true AND (${l.map(b => { const [w, s, e, n] = b.map(v => v.toFixed(6)); return `intersects(shape,'POLYGON((${w} ${s},${e} ${s},${e} ${n},${w} ${n},${w} ${s}))')`; }).join(' OR ')})` }))) { const lot = str(r && r.blklot), rings = polysOf(r && r.shape).flat(); if (/^[0-9A-Z]{4,12}$/i.test(lot) && rings.length) lots.set(lot, { rings, rows: [] }); }
    for (const [i, l] of parts([...lots.keys()].sort(), 200).entries()) for (const r of await page(path.join(dir, `${area.name}-roll-${year}-${i}.json`), ROLL + new URLSearchParams({ $select: 'parcel_number,' + ROLL_FIELDS, $where: `closed_roll_year='${year}' AND parcel_number in(${l.map(q => `'${q}'`).join(',')})`, $order: ':id', $limit: 5000 }))) { const p = lots.get(str(r && r.parcel_number)); if (p) { p.rows.push(rollRow(r)); read++; } }
    return { list: [...lots.values()], read: lots.size, of: `with ${read} rows of the roll year ${year}` }; } },
  'alameda-parcels': { credit: "Alameda County's Parcels (services5.arcgis.com/ROBnTHSNjoZ2Wm1P, no licence stated)", async get(area) {
    const l = await layer(area, 'alameda-parcels', 'https://services5.arcgis.com/ROBnTHSNjoZ2Wm1P/arcgis/rest/services/Parcels/FeatureServer/0', 'UseCode', 'OBJECTID');
    return { list: l.map(f => ({ rings: ringsOf(f.g.rings), year: 0, use: alamedaUse(str(f.a.UseCode)) })).filter(p => p.rings.length), read: l.length }; } },
  'oakland-footprints': { credit: "the City of Oakland's Building Footprints of 2002 and 2003 (data.oaklandca.gov iqfp-6kz5, no licence stated)", async get(area) {
    const [w, s, e, n] = area.box, l = await page(path.join(RAW, 'oakland-footprints', area.name + '.json'), 'https://data.oaklandca.gov/resource/iqfp-6kz5.json?' + new URLSearchParams({ $select: 'nostory,the_geom', $where: `intersects(the_geom,'POLYGON((${w} ${s},${e} ${s},${e} ${n},${w} ${n},${w} ${s}))')`, $order: ':id', $limit: 50000 }));
    return { list: l.map(r => ({ polys: polysOf(r && r.the_geom).map(p => p.slice(0, 1)), floors: num(r && r.nostory) })).filter(p => p.polys.length), read: l.length }; } },   // (the outer ring of each piece: the outlines have no holes)
  'cec-benchmarking': { credit: "the California Energy Commission's Building Energy Benchmarking disclosure files of 2022 to 2025 (energy.ca.gov; the Commission must be credited, and not for profit)", async get(area) {
    const [w, s, e, n] = area.box, last = new Map(), value = v => { const t = str(v).trim().replace(/,/g, ''); return /^-?\d{1,15}(\.\d{1,20})?$/.test(t) ? Number(t) : 0; }; let read = 0;
    for (const [year, at] of [[2022, '2024-03'], [2023, '2025-10'], [2024, '2025-10'], [2025, '2026-09']]) {
      const rows = await page(path.join(RAW, 'cec-benchmarking', year + '.xlsx'), `https://www.energy.ca.gov/sites/default/files/${at}/${year}_Download_ADA.xlsx`, sheetOf, /spreadsheetml|octet-stream/), h = rows.findIndex(r => Object.values(r).some(v => /Year Built/.test(v))), col = {}; if (h < 0) throw new Error(`no headings in the file of ${year}`);
      for (const [k, name] of Object.entries({ id: 'Portfolio Manager Property ID', year: 'Year Built', kind: 'Primary Property Type', size: 'Property GFA', lat: 'Latitude', lon: 'Longitude' })) { const c = Object.keys(rows[h]).find(q => rows[h][q].trim().startsWith(name)); if (!c && k !== 'lat' && k !== 'lon') throw new Error(`no column ${name} in the file of ${year}`); col[k] = c; }
      for (const r of rows.slice(h + 1)) { read++; const lat = value(r[col.lat]), lon = value(r[col.lon]), y = Math.floor(value(r[col.year])); if (!(lon > w && lon < e && lat > s && lat < n) || y < OLDEST || y > THIS_YEAR) continue;
        const id = str(r[col.id]); last.delete(id); last.set(id, { lon, lat, year: y, size: value(r[col.size]), use: cecUse(str(r[col.kind])) }); } }   // (a building is in most of the files: the latest one's word)
    return { list: [...last.values()], read }; } },
  'vegas-parcels': { credit: "the City of Las Vegas's CC_PARCELS_SHP, from the Clark County Assessor (services1.arcgis.com/F1v0ufATbBQScMtY, a disclaimer, no licence stated)", async get(area) {
    const l = await layer(area, 'vegas-parcels', 'https://services1.arcgis.com/F1v0ufATbBQScMtY/ArcGIS/rest/services/CC_PARCELS_SHP/FeatureServer/1', 'CONSTYR,LANDUSE', 'OBJECTID_1');
    return { list: l.map(f => ({ rings: ringsOf(f.g.rings), year: num(f.a.CONSTYR), use: clarkUse(f.a.LANDUSE) })).filter(p => p.rings.length), read: l.length }; } },
  'clark-hotels': { credit: "Clark County's HotelConvTour (maps.clarkcountynv.gov, a disclaimer, no licence stated)", async get(area) {
    const l = await layer(area, 'clark-hotels', 'https://maps.clarkcountynv.gov/arcgis/rest/services/OpenData/Buisness/MapServer/0', 'FacName,NumFloors', 'OBJECTID');   // (the layer has no field that says a place is a hotel: only its name does)
    return { list: l.filter(f => isNum(f.g.x) && isNum(f.g.y)).map(f => ({ lon: f.g.x, lat: f.g.y, floors: Math.floor(num(f.a.NumFloors)), use: /hotel|resort|casino|suites|inn\b|motel/i.test(str(f.a.FacName)) ? 4 : 0 })), read: l.length }; } },
};
// (box: [west, south, east, north], a little wider than the outlines' own in tools/buildings3d.js; none: asked round each outline)
const AREAS = [
  { name: 'sf-core', sources: ['sf-assessor'], join: joinRoll, box: [-122.4256, 37.7645, -122.3845, 37.8125] },
  { name: 'sf', sources: ['sf-assessor', 'sf-parcels'], join: joinRollAndLots },
  { name: 'oakland', sources: ['alameda-parcels', 'oakland-footprints', 'cec-benchmarking'], join: joinOakland, box: [-122.286, 37.793, -122.253, 37.817] },
  { name: 'vegas', sources: ['vegas-parcels', 'clark-hotels'], join: joinVegas, box: [-115.189, 36.079, -115.145, 36.152] },
];

// ---------- the outlines, read as the map reads them (metres east and north of the area's origin) ----------
function outlines(area) {
  const s = Buffer.from(area.data, 'base64'), out = []; let i = 0, px = 0, py = 0;
  const uv = () => { let v = 0, m = 1, b; do { if (i >= s.length) throw new Error('the building data is cut short'); b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { const h = uv(), base = uv(); uv(); const n = uv(), p = []; let x = px + sv(), y = py + sv(); px = x; py = y; p.push([x, y]); for (let k = 1; k < n; k++) { x += sv(); y += sv(); p.push([x, y]); } out.push({ h, base, p }); }
  if (out.length !== area.count) throw new Error(`${area.name}: ${out.length} outlines read, ${area.count} expected`);
  return out;
}
const pip = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const dist = (r, x, y) => { let m = 1e9; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[j], dx = r[i][0] - ax, dy = r[i][1] - ay, l = dx * dx + dy * dy; let t = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); m = Math.min(m, Math.hypot(ax + dx * t - x, ay + dy * t - y)); } return m; };

// ---------- the join: rows to outlines, whatever source the rows came from ----------
const NEAR = 6, G = 40;   // a point in no outline belongs to the nearest within NEAR metres (a parcel's point is often just off the simplified wall); G: the side of a square of the search grid
const fits = (b, v, top = 63) => v > 0 && v <= top && b.h / v >= 2.6 && b.h / v <= 6;   // (a floor is 2.6 to 6 m; 63 is the most a character holds: pack writes it for more)
const impossible = (b, y) => (y <= 1900 && b.h > 45) || (y < 1930 && b.h > 135) || (y > 1930 && y < 1956 && b.h > 95);   // (nothing here over 45 m is from 1900 or before, which the roll writes for "not known"; over 135 m before 1930; over 95 m from 1931 to 1955)
const commonest = (l, tie) => { const m = new Map(); l.forEach(v => m.set(v, (m.get(v) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || (tie ? tie(a[0], b[0]) : 0))[0][0]; };
function join(B, rows, origin) {
  const kx = 111320 * Math.cos(origin[1] * Math.PI / 180), cell = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G), grid = new Map(), s = { points: rows.length, inside: 0, near: 0, out: 0, own: 0, adopted: 0, badYear: 0, badFloors: 0, other: 0, mixed: 0 };
  B.forEach((b, i) => { b.rows = []; const X = b.p.map(q => q[0]), Y = b.p.map(q => q[1]); for (let gx = Math.floor((Math.min(...X) - NEAR) / G); gx <= Math.floor((Math.max(...X) + NEAR) / G); gx++) for (let gy = Math.floor((Math.min(...Y) - NEAR) / G); gy <= Math.floor((Math.max(...Y) + NEAR) / G); gy++) { const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  for (const r of rows) { const x = (r.lon - origin[0]) * kx, y = (r.lat - origin[1]) * 111320, l = grid.get(cell(x, y)) || [];
    let hit = l.filter(i => pip(B[i].p, x, y)); if (hit.length) s.inside++; else { let m = NEAR, k = -1; for (const i of l) { const d = dist(B[i].p, x, y); if (d < m) { m = d; k = i; } } if (k >= 0) { hit = [k]; s.near++; } else s.out++; }
    if (r.use) for (const i of hit) B[i].rows.push(r); }   // (every piece of a building that holds the point: a tower's parts stand on one another)
  // a piece of a building with no point of its own takes the rows of the piece it stands in, on or against: one holds the other's middle, or they touch (1.5 m) and one
  // of them starts above the ground (a building:part, never a separate house) or both are of one height (3 m, tall). Two rounds, so a piece reached through another is
  // reached. A tower's piece takes first of all a record whose floors fit its height, not the bank's at its foot
  B.forEach(b => { b.c = [b.p.reduce((a, q) => a + q[0], 0) / b.p.length, b.p.reduce((a, q) => a + q[1], 0) / b.p.length]; if (b.rows.length) s.own++; });
  for (let r = 0; r < 2; r++) { const add = [];
    B.forEach((b, i) => { if (b.rows.length) return; const near = new Set(); for (const q of b.p.concat([b.c])) (grid.get(cell(q[0], q[1])) || []).forEach(k => k !== i && B[k].rows.length && near.add(k)); let best = -1, bs = 0;
      for (const k of near) { const o = B[k], hold = pip(o.p, b.c[0], b.c[1]) || pip(b.p, o.c[0], o.c[1]), touch = b.p.some(q => dist(o.p, q[0], q[1]) < 1.5) || o.p.some(q => dist(b.p, q[0], q[1]) < 1.5), same = Math.abs(o.h - b.h) <= 3 && b.h >= 25;
        const sc = hold ? 3 : touch && (b.base > 0 || o.base > 0) ? 2 : touch && same ? 1 : 0, v = sc && sc * 1000 + (b.h >= 25 && o.rows.some(r => fits(b, r.floors)) ? 5000 : 0) - Math.abs(o.h - b.h); if (sc && v > bs) { bs = v; best = k; } }
      if (best >= 0) add.push([b, B[best].rows]); });
    add.forEach(([b, l]) => { b.rows = l; s.adopted++; }); }
  for (const b of B) { b.year = b.era = b.use = b.floors = 0; if (!b.rows.length) continue;
    // floors: the most any row gives that fits the drawn height (a condominium's row counts its own flat, often 1; a few rows hold an area by mistake)
    const given = b.rows.map(r => r.floors).filter(v => v > 0), ok = given.filter(v => fits(b, v)); if (ok.length) b.floors = Math.max(...ok); else if (given.length) s.badFloors++;
    // the year and the use: the commonest, the earlier of two as common. Over 40 m only of rows that are the building's own: where any row's floors fit, those that come near
    // the most (not a shop's at its foot); where none does, all but the ones with far too few floors for it (what stood there before, or stands at its foot), which a flat's
    // own count in a building of many homes is not
    const homes = b.rows.length > 20, l = b.h < 40 ? b.rows : b.floors ? b.rows.filter(r => fits(b, r.floors) && r.floors >= b.floors * 0.7) : b.rows.filter(r => !r.floors || b.h / r.floors <= 8 || (homes && r.use === 3)); if (!l.length) { s.other++; continue; }
    const ys = l.map(r => r.year).filter(y => y >= OLDEST && y <= THIS_YEAR && Number.isInteger(y));
    if (ys.length) { const y = commonest(ys, (p, q) => p - q); if (new Set(ys.map(eraOf)).size > 1) s.mixed++; if (impossible(b, y)) s.badYear++; else { b.year = y; b.era = eraOf(y); } }
    b.use = commonest(l.map(r => r.use)); }
  return s;
}

// ---------- shapes on shapes: parcels and footprints against the outlines ----------
const flat = o => { const kx = 111320 * Math.cos(o[1] * Math.PI / 180); return q => [(q[0] - o[0]) * kx, (q[1] - o[1]) * 111320]; };
const turn = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const shape = rings => { const s = { rings, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; for (const r of rings) for (const [x, y] of r) { s.x0 = Math.min(s.x0, x); s.y0 = Math.min(s.y0, y); s.x1 = Math.max(s.x1, x); s.y1 = Math.max(s.y1, y); } return s; };
const apart = (a, b, d) => a.x0 > b.x1 + d || b.x0 > a.x1 + d || a.y0 > b.y1 + d || b.y0 > a.y1 + d;
const holds = (s, x, y) => s.rings.reduce((c, r) => c !== pip(r, x, y), false);   // (in an odd number of its rings: a ring in a ring is a hole)
// a shape as triangles from its rings' first points, each counted for or against, so that together they are the shape, whatever its form
const fans = s => s.fans || (s.fans = s.rings.flatMap((r, i) => { const hole = s.rings.reduce((c, q, k) => k !== i && pip(q, r[0][0], r[0][1]) ? !c : c, false), sign = turn(r) < 0 === hole ? 1 : -1, l = [];
  for (let k = 1; k + 1 < r.length; k++) { const t = [r[0], r[k], r[k + 1]], a = turn(t); if (a) l.push({ t: a < 0 ? t.reverse() : t, by: Math.sign(a) * sign }); } return l; }));
const cut = (p, t) => { for (let i = 0; i < 3 && p.length; i++) { const [ax, ay] = t[i], [bx, by] = t[(i + 1) % 3], side = q => (bx - ax) * (q[1] - ay) - (by - ay) * (q[0] - ax), out = []; for (let k = 0, j = p.length - 1; k < p.length; j = k++) { const u = side(p[j]), v = side(p[k]); if (u >= 0 !== v >= 0) { const f = u / (u - v); out.push([p[j][0] + (p[k][0] - p[j][0]) * f, p[j][1] + (p[k][1] - p[j][1]) * f]); } if (v >= 0) out.push(p[k]); } p = out; } return p; };
const size = s => fans(s).reduce((a, f) => a + turn(f.t) * f.by, 0), shared = (a, b) => { if (apart(a, b, 0)) return 0; let m = 0; for (const f of fans(a)) for (const g of fans(b)) m += turn(cut(f.t, g.t)) * f.by * g.by; return m; };   // (square metres)
const near = (a, b, d) => !apart(a, b, d) && (a.rings.some(r => r.some(q => holds(b, q[0], q[1]) || b.rings.some(o => dist(o, q[0], q[1]) < d))) || b.rings.some(r => r.some(q => holds(a, q[0], q[1]) || a.rings.some(o => dist(o, q[0], q[1]) < d))));
const within = (b, q, d) => pip(b.p, q[0], q[1]) || dist(b.p, q[0], q[1]) < d;
// a point surely inside an outline: the middle of its widest stretch at half height (between corners, never through one)
function heart(p) { const Y = p.map(q => q[1]), m = (Math.min(...Y) + Math.max(...Y)) / 2, y = (Math.max(...Y.filter(v => v <= m)) + Math.min(...Y.filter(v => v > m))) / 2, X = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y)) X.push(p[j][0] + (p[i][0] - p[j][0]) * (y - p[j][1]) / (p[i][1] - p[j][1])); X.sort((a, b) => a - b); let w = -1, x = p[0][0]; for (let i = 0; i + 1 < X.length; i += 2) if (X[i + 1] - X[i] > w) { w = X[i + 1] - X[i]; x = (X[i] + X[i + 1]) / 2; } return [x, y]; }
const most = m => m.size ? [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : 0, add = (m, k, v) => k && m.set(k, (m.get(k) || 0) + v);
const start = B => B.forEach(b => { b.s = shape([b.p]); b.size = size(b.s); b.heart = heart(b.p); });
const lay = (records, origin) => { const xy = flat(origin); for (const r of records) r.s = shape(r.rings.map(l => l.map(xy))); return records; };
const under = (b, parcels, share) => parcels.map(p => ({ p, m: shared(p.s, b.s) })).filter(o => o.m > share * b.size);

// ---------- each area's join ----------
const told = s => `${s.points} with a point (${s.inside} in an outline, ${s.near} within ${NEAR} m of one, ${s.out} in none); ${s.own} outlines by a point of their own, ${s.adopted} from the piece they stand on\n  not believed: ${s.badYear} years, ${s.badFloors} floor counts, ${s.other} records of far too low a building; rows of more than one age: ${s.mixed}`;
// 1900 on a roll row with no floors is the roll's "not known": an outline's year of 1900 is kept only where a row of that year has a floor count (whether or not the count fits its height)
function clear1900(B) { let n = 0; for (const b of B) if (b.year === 1900 && !b.rows.some(r => r.year === 1900 && r.floors)) { b.year = 0; n++; } return `years of 1900 that mean not known: ${n}`; }
function joinRoll(B, got, origin) { const s = join(B, got['sf-assessor'], origin); return told(s) + '\n  ' + clear1900(B); }
// the roll's points; then, for an outline they give no year, the parcels under it (each over three tenths of it) with their own rows
function joinRollAndLots(B, got, origin) {
  const s = join(B, got['sf-assessor'], origin), blank = clear1900(B), none = B.filter(b => !b.year), lots = lay(got['sf-parcels'], origin); let by = 0; start(B);
  for (const b of none) { const rows = under(b, lots, 0.3).flatMap(o => o.p.rows), low = (p, q) => p - q, ys = rows.filter(r => r.year >= OLDEST && r.year <= THIS_YEAR && (r.year !== 1900 || r.floors)).map(r => r.year), fl = rows.map(r => r.floors).filter(v => fits(b, v)), us = rows.map(r => r.use).filter(Boolean);
    const y = ys.length ? commonest(ys, low) : 0; if (y && !impossible(b, y)) b.year = y; if (fl.length) b.floors = Math.max(...fl); if (us.length) b.use = commonest(us, low); if (y || fl.length || us.length) by++; }
  return told(s) + `\n  by the parcel under them: ${by} outlines; ${blank}`;
}
// pieces of one building share its year (and its use, where they have none): one stands in the other, or they touch (1.5 m) and one of them starts above the ground. Two rounds, as in join.
// since, over TALL_LV metres (the Strip): a tower takes no year from before it, and the pieces that would give one lose it too, with every piece of that year touching those
function shareYears(B, since) {
  let given = 0, lost = 0;
  for (let round = 0; round < 2; round++) { const give = [], drop = new Set();
    for (const b of B) { if (b.year || b.dropped) continue;
      let l = B.filter(o => o !== b && o.year && !apart(o.s, b.s, 1.5) && (pip(o.p, b.heart[0], b.heart[1]) || pip(b.p, o.heart[0], o.heart[1]) || ((b.base > 0 || o.base > 0) && near(o.s, b.s, 1.5))));
      if (since && b.h > TALL_LV) { l.forEach(o => o.year < since && drop.add(o)); l = l.filter(o => o.year >= since); }
      if (l.length) give.push([b, l.reduce((p, o) => Math.abs(o.h - b.h) < Math.abs(p.h - b.h) ? o : p)]); }
    for (const o of drop) for (const q of B) if (!drop.has(q) && q.year === o.year && near(q.s, o.s, 1.5)) drop.add(q);   // (a set gives what is added to it while it is read)
    for (const o of drop) { o.year = 0; o.dropped = true; lost++; }
    for (const [b, o] of give) { b.use = b.use || o.use; if (o.year) { b.year = o.year; given++; } } }
  return { given, lost };
}
// Oakland: the use most of an outline's parcels have; the year of the Energy Commission's largest building that stands in it (or within NEAR metres: these are all large, so there one of the tall outlines goes before a lower one, late, that is nearer); the floors of the footprint of its own
// shape (six tenths of the larger of the two), when it was there by the time of the pictures those were drawn from
function joinOakland(B, got, origin) {
  const parcels = lay(got['alameda-parcels'], origin), xy = flat(origin), prints = got['oakland-footprints'].map(f => ({ floors: f.floors, s: f.polys.map(p => shape(p.map(r => r.map(xy)))).sort((p, q) => size(q) - size(p))[0] })); let off = 0, same = 0, badFloors = 0, badYear = 0; start(B);
  for (const b of B) { b.big = null; b.year = b.use = b.floors = 0; }
  for (const c of got['cec-benchmarking']) { const q = xy([c.lon, c.lat]); let l = B.filter(b => pip(b.p, q[0], q[1])); if (!l.length) { const near = B.map(b => ({ b, d: dist(b.p, q[0], q[1]) })).filter(o => o.d < NEAR).sort((u, v) => !!u.b.late - !!v.b.late || u.d - v.d); l = near.slice(0, 1).map(o => o.b); } if (!l.length) off++; for (const b of l) if (!b.big || c.size > b.big.size) b.big = c; }
  for (const b of B) { const uses = new Map(); for (const o of under(b, parcels, 0.08)) add(uses, o.p.use, o.m); b.use = most(uses); if (b.big) { b.year = b.big.year; b.use = b.use || b.big.use; }
    let m = 0.6, f = null; for (const p of prints) { const k = shared(p.s, b.s) / Math.max(size(p.s), b.size); if (k > m) { m = k; f = p; } }
    if (f) { same++; if (fits(b, f.floors)) b.floors = b.year > 2004 ? 0 : Math.round(f.floors); else if (f.floors) badFloors++; }
    if (b.year && impossible(b, b.year)) { b.year = 0; badYear++; } }
  const s = shareYears(B, 0); return `${got['cec-benchmarking'].length} buildings with a year (${off} on no outline), ${same} outlines with a footprint of their own shape\n  not believed: ${badYear} years, ${badFloors} floor counts; years from a piece of the same building: ${s.given}`;
}
// Las Vegas: the year and the use most of an outline's parcels have; a hotel where a hotel's point stands on it or on its parcel; the floors of such a point, the ones that fit its height best (a
// low piece takes only those of a point on itself: not a podium its tower's, nor a lower outline, late, that of a point beside it where one of the first is as near). A parcel's year can be of what stood there before: nothing over TALL_LV metres is older than SINCE_LV
const TALL_LV = 135, SINCE_LV = 1990;
function joinVegas(B, got, origin) {
  const parcels = lay(got['vegas-parcels'], origin), xy = flat(origin), points = got['clark-hotels'].map(p => ({ q: xy([p.lon, p.lat]), floors: p.floors, hotel: p.use === 4 })), key = (p, y) => y + JSON.stringify(p.rings), old = new Set(), tops = B.filter(b => b.late === false); let badYear = 0, badFloors = 0; start(B);
  for (const b of B) { const uses = new Map(), years = new Map(); b.on = under(b, parcels, 0.08); b.dropped = false; for (const o of b.on) { add(uses, o.p.use, o.m); if (o.p.year >= 1900 && o.p.year <= THIS_YEAR) add(years, o.p.year, o.m); } b.use = most(uses); b.year = most(years);
    const on = points.filter(p => within(b, p.q, NEAR) && !(b.late && !pip(b.p, p.q[0], p.q[1]) && tops.some(t => within(t, p.q, NEAR)))), beside = points.filter(p => b.on.some(o => o.m > 0.5 * b.size && holds(o.p.s, p.q[0], p.q[1]))), of = [on, b.h >= 25 ? beside : []]; if ((!b.use || b.use === 2) && on.concat(beside).some(p => p.hotel)) b.use = 4;
    const l = of.map(l => l.map(p => p.floors).filter(v => fits(b, v, 70))).find(l => l.length); b.floors = l ? l.reduce((p, v) => Math.abs(b.h / v - 3.4) < Math.abs(b.h / p - 3.4) ? v : p) : 0; if (!l && of.some(l => l.length)) badFloors++;
    if (b.year && b.h > TALL_LV && b.year < SINCE_LV) { b.year = 0; b.dropped = true; badYear++; for (const o of b.on) if (o.m > 0.3 * b.size) old.add(key(o.p, o.p.year)); } if (b.year && impossible(b, b.year)) { b.year = 0; badYear++; } }
  for (const b of B) if (b.year && b.on.some(o => o.m > 0.3 * b.size && old.has(key(o.p, b.year)))) { b.year = 0; b.dropped = true; badYear++; }   // (what stands on that same parcel with that same year)
  const s = shareYears(B, SINCE_LV); return `${points.length} places to visit, ${points.filter(p => p.floors).length} with floors\n  not believed: ${badYear + s.lost} years, ${badFloors} floor counts; years from a piece of the same building: ${s.given}`;
}

// ---------- packing ----------
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', pack = B => B.map(b => A64[b.era * 8 + b.use] + A64[Math.min(63, b.floors)]).join('');
const count = (l, f, names) => { const m = {}; l.forEach(b => { const k = names[f(b)]; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).sort((p, q) => names.indexOf(p) - names.indexOf(q)).map(k => `${k} ${m[k]}`).join(', '); };

(async () => {
  const win = {}; vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d/buildings.js'), 'utf8'), vm.createContext({ window: win }), { filename: 'buildings.js' });   // (the repository's own file)
  const areas = [], credits = new Map();
  for (const a of AREAS) {
    const fa = win.M3D.buildingData.areas.find(x => x.name === a.name); if (!fa) throw new Error('no outlines for ' + a.name);
    const B = outlines(fa), o = fa.origin, kx = 111320 * Math.cos(o[1] * Math.PI / 180), spans = B.map(b => { const X = b.p.map(q => q[0]), Y = b.p.map(q => q[1]); return [o[0] + Math.min(...X) / kx, o[1] + Math.min(...Y) / 111320, o[0] + Math.max(...X) / kx, o[1] + Math.max(...Y) / 111320]; }), got = {}, notes = [];
    for (const n of a.sources) { const src = SOURCES[n], g = await src.get(a, spans); got[n] = g.list; notes.push(`${n} ${g.read} read${g.of ? ', ' + g.of : ''}`); credits.set(src.credit, (credits.get(src.credit) || []).concat(a.name + (/^roll year/.test(g.of) ? ', ' + g.of : ''))); }
    if (fa.first) B.forEach((b, i) => { b.late = i >= fa.first; });   // (late: those that come after an area's first, the lower ones of Oakland and Las Vegas)
    const said = a.join(B, got, o);
    // where the area says so (the taller outlines of Oakland and Las Vegas), those first in its list are joined among themselves, as before the rest were added after them, and keep what was found then
    if (fa.first) { const H = outlines(fa).slice(0, fa.first); a.join(H, got, o); H.forEach((h, i) => Object.assign(B[i], { year: h.year, use: h.use, floors: h.floors })); }
    for (const b of B) b.era = eraOf(b.year);
    areas.push({ name: a.name, count: B.length, len: fa.data.length, data: pack(B) });
    const cover = l => `${l.length} outlines: ${l.filter(b => b.year || b.use || b.floors || (b.rows && b.rows.length)).length} with a record, ${l.filter(b => b.era).length} with an age, ${l.filter(b => b.floors).length} with a floor count`;
    console.log(`${a.name}: ${notes.join('; ')}\n  ${said}`); console.log(`  all        ${cover(B)}`); for (const h of [40, 100]) console.log(`  ${h} m up   ${cover(B.filter(b => b.h >= h))}`);
    console.log(`  age: ${count(B, b => b.era, ERAS)}\n  use: ${count(B, b => b.use, USES)}`);
  }
  const out = '// Generated by tools/era3d.js (do not edit by hand): how old each real building is, how many floors it has and what it is for, for js/map3d/real.js.\n'
    + [...credits].map(([c, l]) => `// From ${c}: ${l.join('; ')}.\n`).join('')
    + '// Joined to the outlines of js/map3d/buildings.js by where they stand; no address, name or value is kept. Two characters an outline, in the order of the\n'
    + '// area\'s outlines, each a number by its place in A-Z a-z 0-9 - _ : first age * 8 + use (age 0 not known, 1 to 1929, 2 to 1959, 3 to 1984, 4 to 1999, 5 since; use 0 not known,\n'
    + '// 1 office, 2 shops, 3 homes, 4 hotel, 5 industry, 6 civic), then the floors (0 not known). len: the length of the outlines\' own data, so a list made for other\n'
    + '// outlines is left unused.\n'
    + 'window.M3D = window.M3D || {}; window.M3D.eraData = ' + JSON.stringify({ areas }) + ';\n';
  fs.writeFileSync(path.join(root, 'js/map3d/era.js'), out);
  console.log(`requests sent now: ${stats.asked} (${stats.bytes} bytes); pages read from disk: ${stats.fromDisk}`);
  console.log(`js/map3d/era.js: ${out.length} bytes raw, ${zlib.gzipSync(Buffer.from(out), { level: 9 }).length} gzipped`);
})().catch(e => { console.error('era3d: ' + e.message); process.exit(1); });
