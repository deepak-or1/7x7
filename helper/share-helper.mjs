// A public postcard built solely from the details in the share URL.
const BRAND = 'Seven by Seven';
const ICONS = 'https://deepak-or1.github.io/7x7/icons/';
const ART_ALT = {
  'alcatraz': 'The lighthouse and cellhouse on Alcatraz Island',
  'bay': 'Golden Gate Bridge over the bay with sailboats',
  'bayview': 'A heron in the tidal marsh at Heron’s Head Park',
  'bernal-heights': 'The footpath to the radio mast on Bernal Hill',
  'castro-upper-market': 'The Castro Theatre marquee and a rainbow flag against the hills',
  'chinatown': 'Chinatown’s Dragon Gate framed by red lanterns and storefronts',
  'crocker-amazon': 'Soccer fields below the southern slopes of McLaren Park',
  'diamond-heights': 'Terraced homes looking down into Glen Canyon',
  'downtown-civic-center': 'San Francisco City Hall’s green dome above a broad plaza',
  'east': 'Lake Merritt under strings of lights in the East Bay',
  'excelsior': 'The amphitheater in McLaren Park among hillside trees',
  'financial-district': 'Ferry Building clock tower on the Embarcadero waterfront',
  'glen-park': 'The chert outcrops and winding trail of Glen Canyon',
  'golden-gate-park': 'The Conservatory of Flowers and its garden in Golden Gate Park',
  'haight-ashbury': 'Colorful Victorians with flower decorations and a corner turret',
  'inner-richmond': 'Clement Street storefronts with striped awnings and sidewalk trees',
  'inner-sunset': 'The N Judah passing the forested slopes of Mount Sutro',
  'lakeshore': 'Reeds and a rowboat on Lake Merced at sundown',
  'marin': 'Sailboats and the Marin waterfront below Mount Tamalpais',
  'marina': 'The Palace of Fine Arts rotunda reflected in the lagoon',
  'mission': 'The San Francisco skyline above the palms of Dolores Park',
  'nob-hill': 'A cable car climbing past Grace Cathedral',
  'noe-valley': 'Striped farmers market tents in front of hillside houses',
  'north': 'Vineyards and a barn among the rolling hills of the North Bay',
  'north-beach': 'Coit Tower and the twin spires of Saints Peter and Paul Church in North Beach',
  'ocean-view': 'The sundial in the landscaped circle at Ingleside Terraces',
  'outer-mission': 'The brick arches of the Geneva Car Barn beside the streetcar tracks',
  'outer-richmond': 'The Cliff House and Seal Rocks at Lands End',
  'outer-sunset': 'Surf breaking at Ocean Beach beside the Sunset dunes',
  'pacific-heights': 'A view of the bay from the Lyon Street steps',
  'parkside': 'Pine Lake at the edge of Stern Grove',
  'penin': 'A lighthouse and surf along the Peninsula coast',
  'potrero-hill': 'A steep street with the downtown towers in the distance',
  'presidio': 'The Golden Gate Bridge from Crissy Field, framed by cypresses',
  'presidio-heights': 'Temple Emanu-El’s terracotta dome framed by homes and trees',
  'russian-hill': 'Lombard Street winding downhill between flowering beds and houses',
  'seacliff': 'China Beach and the Golden Gate beyond the cliffs',
  'south': 'Blossoming orchards in the Santa Clara Valley',
  'south-of-market': 'Ballpark lights and boats along McCovey Cove',
  'treasure-island-ybi': 'The Bay Bridge and the San Francisco skyline across the water',
  'twin-peaks': 'Sutro Tower above the twin grassy summits',
  'vegas': 'Las Vegas Strip skyline with an observation wheel',
  'visitacion-valley': 'A flowering path through the Visitacion Valley Greenway',
  'west-of-twin-peaks': 'A streetcar emerging from the West Portal tunnel',
  'western-addition': 'The Painted Ladies overlooking a grassy slope with the skyline behind them',
};
const CATEGORIES = new Set(['Food', 'Drinks', 'Coffee', 'View', 'Shop', 'Park', 'Other']);
const FIELDS = new Set(['n', 'a', 'k', 'p', 'r']);
const POINT = /^(-?\d{1,3}(?:\.\d{1,5})?),(-?\d{1,3}(?:\.\d{1,5})?)$/;

const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https://deepak-or1.github.io; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => value.replace(/[&<>"']/g, character => ENTITIES[character]);

function readPlace(url) {
  // URLSearchParams accepts broken percent encodings and silently ignores empty fields.
  try { decodeURIComponent(url.search); } catch { return null; }
  if (url.search.slice(1).split('&').some(field => !field.includes('='))) return null;

  const fields = new Map();
  for (const [key, value] of url.searchParams) {
    if (!FIELDS.has(key) || fields.has(key)) return null;
    fields.set(key, value);
  }

  const name = (fields.get('n') || '').trim();
  const area = (fields.get('a') || '').trim();
  const category = fields.get('k');
  const region = fields.get('r');
  if (!name || [...name].length > 120 || [...area].length > 100) return null;
  if (/[\u0000-\u001f\u007f-\u009f]/u.test(name + area)) return null;
  if (!CATEGORIES.has(category) || !Object.hasOwn(ART_ALT, region)) return null;

  const point = fields.get('p') || '';
  const coordinates = POINT.exec(point);
  if (!coordinates || Math.abs(Number(coordinates[1])) > 90 || Math.abs(Number(coordinates[2])) > 180) return null;

  return { name, area, category, point, region };
}

function renderPlace({ name, area, category, point, region }) {
  const title = escape(area ? `${name} · ${area}` : name);
  const art = `${ICONS}share-${region}.jpg`;
  const artDescription = ART_ALT[region];
  // As in the app, Apple Maps uses q as the pin's label when ll is present.
  const apple = new URL('https://maps.apple.com/');
  apple.searchParams.set('ll', point);
  apple.searchParams.set('q', name);
  const google = new URL('https://www.google.com/maps/search/');
  google.searchParams.set('api', '1');
  google.searchParams.set('query', point);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex, nofollow">
<title>${title} | ${BRAND}</title>
<link rel="icon" href="${ICONS}icon-180.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:title" content="${title}">
<meta property="og:image" content="${art}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${artDescription}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:image" content="${art}">
<meta name="twitter:image:alt" content="${artDescription}">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #faf7f0; color: #153637; font: 1rem/1.45 system-ui, sans-serif; }
  main { max-width: 35rem; margin: 0 auto; padding: clamp(1rem, 5vw, 2.5rem); }
  .brand { display: flex; align-items: center; gap: .5rem; margin: 0 0 .8rem; font-size: .875rem; font-weight: 750; }
  .flag { display: inline-block; position: relative; width: .8rem; height: .9rem; border-left: 2px solid currentColor; }
  .flag::before { content: ""; position: absolute; inset: 0 0 auto 0; height: .58rem; background: #a85825; clip-path: polygon(0 0, 100% 0, 73% 50%, 100% 100%, 0 100%); }
  article { overflow: hidden; border-radius: 1rem; background: #153637; color: #fff2cf; box-shadow: 0 .65rem 1.8rem #15363720; }
  img { display: block; width: 100%; height: auto; aspect-ratio: 1200 / 630; background: #24494a; }
  .details { padding: clamp(1.25rem, 5vw, 2rem); }
  .category { margin: 0 0 .5rem; color: #ffc76b; font-size: .75rem; font-weight: 800; letter-spacing: .13em; text-transform: uppercase; }
  h1 { margin: 0; font-size: clamp(2.35rem, 8vw, 3.75rem); font-weight: 850; line-height: .98; letter-spacing: -.055em; overflow-wrap: anywhere; }
  .area { margin: .625rem 0 0; color: #e7d9b8; overflow-wrap: anywhere; }
  nav { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: 1.4rem; }
  nav a { display: grid; flex: 1 1 7rem; min-height: 2.75rem; place-items: center; padding: .45rem .6rem; border: 1px solid #b3b6a0; border-radius: .55rem; color: inherit; font-weight: 700; text-align: center; text-decoration: none; }
  nav a:first-child { border-color: #fff2cf; background: #fff2cf; color: #153637; }
  nav a:hover { text-decoration: underline; }
  nav a:focus-visible { outline: 2px solid #ffc76b; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <p class="brand"><span class="flag" aria-hidden="true"></span>${BRAND}</p>
  <article aria-labelledby="place-name">
    <img src="${art}" width="1200" height="630" alt="${artDescription}">
    <div class="details">
      <p class="category">${category === 'Other' ? 'Local spot' : escape(category)}</p>
      <h1 id="place-name" dir="auto">${escape(name)}</h1>
      ${area ? `<p class="area" dir="auto">${escape(area)}</p>` : ''}
      <nav aria-label="Open in maps">
        <a href="${escape(apple.href)}" rel="noreferrer">Apple Maps</a>
        <a href="${escape(google.href)}" rel="noreferrer">Google Maps</a>
      </nav>
    </div>
  </article>
</main>
</body>
</html>`;
}

export default {
  fetch(request) {
    const url = new URL(request.url);
    const respond = (status, body, headers = {}) => new Response(request.method === 'HEAD' ? null : body, {
      status,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', ...HEADERS, ...headers },
    });

    if (url.pathname !== '/place' && url.pathname !== '/health') return respond(404, 'Not found.');
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return respond(405, 'Method not allowed.', { Allow: 'GET, HEAD' });
    }
    if (url.pathname === '/health') {
      if (url.search) return respond(400, 'Invalid health request.');
      return new Response(null, { status: 204, headers: { ...HEADERS, 'Access-Control-Allow-Origin': '*' } });
    }

    const place = readPlace(url);
    if (!place) return respond(400, 'This place link is incomplete or invalid.');
    return respond(200, request.method === 'HEAD' ? null : renderPlace(place), { 'Content-Type': 'text/html; charset=utf-8' });
  },
};
