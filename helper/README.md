# Link helper

`link-helper.js` is the small service behind pasting a short Maps link into the app's search. A phone's Share button gives a short link (`maps.apple/p/…`, `maps.app.goo.gl/…`, `goo.gl/maps/…`) that hides the place behind a redirect, and a web page is not allowed to follow that redirect itself. The helper follows it and answers with the full link it leads to, plus the coordinates when that link has none: `GET /?u=<short link>` answers `200 { url, lat?, lon? }` or `4xx { error }`.

It is not part of the site: `index.html` and `tools/build.js` do not load it. It runs as the Cloudflare Worker `sbs-link` (`https://sbs-link.deepak-d-or1.workers.dev/`, the `HELPER` constant in `js/link.js`). To update it, paste the whole of `link-helper.js` into that Worker's code editor in the Cloudflare dashboard and deploy. Request logs are switched off for the Worker there, and the code keeps and logs nothing itself.

It refuses:

- any caller other than the live site (`https://deepak-or1.github.io`) and local previews on `localhost` or `127.0.0.1` (403)
- any method but `GET` (405; `OPTIONS` gets the CORS answer)
- a missing link, or one longer than 300 characters (400)
- anything that is not an `https` short Maps link, or one with a port or a user name or password in it (400)
- a redirect that leads anywhere but Apple or Google Maps (or to one of their addresses with a port or user info), or more than five hops (422)
- to return a page's content: only the final link, and coordinates read from a Google page when the link lacks them

# Video helper

`video-helper.js` stores the video files that people add to spots, sections and places. A video is too big for the log's database, so the file lives in a Cloudflare R2 bucket and the log keeps only its still frame and a small record (`js/photos.js`). Like the link helper it is not part of the site: `index.html` and `tools/build.js` do not load it. Its header lists what it answers and refuses.

Each log is named by its video code: 64 characters worked out on the device from the log's secret key. The Worker receives a derived write key for uploads and deletes. It never receives the log key. Only codes in `ALLOW` are accepted. Anyone with a complete video URL can read the original file, including embedded metadata.

## Shared storage and request limits

The video Worker checks every log against one budget. It allows 5 GiB total in the bucket, 50 MiB per file, 10,000 Class A operations per UTC day and 40,000 Class B operations per UTC day. Over 31 days that allows 310,000 Class A and 1,240,000 Class B operations. These limits leave room under [R2 Standard's free allowances](https://developers.cloudflare.com/r2/pricing/). Other buckets, direct access and charges from other services are outside this budget.

One SQLite-backed Durable Object reserves usage across devices, including uploads still in progress. A read reserves both HEAD and GET. A write reserves HEAD, the first list page and PUT. Every additional list page costs another Class A operation. A failed attempt still counts. The Worker returns 429 at the daily limit, 507 for insufficient space and 503 if the budget is unavailable. Authorized deletion stays available and frees space. An interrupted upload with an unknown outcome can leave space reserved. Check the bucket and outstanding reservations with uploads stopped before repairing a discrepancy. Do not reset the daily counters.

## Setup

1. Use one private Standard bucket named `sbs-videos` with no public domain or other writers. Keep Workers on the Free plan.
2. Restrict the GitHub Actions environment `video-storage` to the `main` branch. Set its secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` with a short-lived Workers Scripts Edit token for this account. Run **Deploy video storage** on main. This deploys `sbs-video` with `helper/wrangler.video.toml`, binding the bucket and SQLite budget. Keep request logs off and leave `LOCAL` unset.
3. The first deploy without `VIDEO_ALLOW` denies every log. On the hosted site open the intended shared log’s Settings and choose “Copy video code”. Save the code as the environment secret `VIDEO_ALLOW` and run the workflow again. Use comma-separated codes without spaces for multiple logs. Never commit codes or paste a share link. A supplied list replaces the whole list. Omitting it on later deployments preserves the existing Worker secret.
4. Reload and check that Settings shows “Videos: on for this log”. Test upload, playback and deletion. Revoke the temporary Cloudflare token and remove it from the environment after deployment. The production endpoint in `js/sync-config.js` is only enabled on the GitHub Pages origin.

Run `node --test tools/video-quota-test.cjs` locally. For a preview, `node tools/video-dev.js --port 8788` runs the same code with the bucket and budget in memory. Use `?video=http://127.0.0.1:8788` on a local preview.

# Notification sender

`push-helper.js` sends a notification to the other phones on a log when someone changes it. A web page cannot do this itself, because every message must be encrypted for the phone it goes to and signed with a key the page must not hold. The page reads the phones' subscriptions from the log and posts them with a short message. The Worker `sbs-push` encrypts the message for each phone, signs it and passes it to that phone's push service. It keeps and logs nothing about messages or phones. Like the other helpers it is not part of the site, and its header lists its addresses and answers.

Each log is named by its notification code: 64 characters worked out on the device from the log's secret key. The Worker receives a derived write key with every request and never receives the log key. The Worker makes the signing key itself on first use and keeps it in its Durable Object, so there is no key to create or save. Deleting that object means every phone has to turn notifications on again.

It refuses:

- any caller other than the live site, and any code that is not in `ALLOW` or does not match the write key sent with it (403)
- a body over 8192 bytes (413), or one that is not the expected JSON (400)
- more than 10 phones in one request, a title over 80 characters, or a text over 240 characters (400)
- to send to anything but the push services of Google, Mozilla, Apple and Microsoft. That phone gets the status -1 and the others still get the message

It answers 503 if the signing key cannot be read.

## Setup

1. Restrict the GitHub Actions environment `notifications` to the `main` branch. Set its secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` with a short-lived Workers Scripts Edit token for this account. Run **Deploy notifications** on main. This deploys `sbs-push` with `helper/wrangler.push.toml`. Keep request logs off and leave `LOCAL` and `PUSH_HOSTS` unset.
2. The first deploy without `PUSH_ALLOW` denies every log. On the hosted site open the shared log’s Settings and choose “Copy notification code”. Save the code as the environment secret `PUSH_ALLOW` and run the workflow again. Use comma-separated codes without spaces for multiple logs. Never commit codes or paste a share link. A supplied list replaces the whole list. Omitting it on later deployments preserves the existing Worker secret.
3. Reload, then turn Notifications on in Settings on each phone. On an iPhone do this in the app opened from the Home Screen. Add a spot on one phone and check that the other shows it. Revoke the temporary Cloudflare token and remove it from the environment after deployment.

Run `node --test tools/push-test.cjs` locally. It uses a stand-in push service and sends nothing over the network.

# Place previews

The public `sbs-share` Worker renders a read-only postcard directly from a link. It needs no database, bucket, or log credentials. The link includes the name, area, category, coordinates (up to five decimal places), and illustration identifier. Anyone can forward or modify these fields. Changes to the private log do not update or revoke a link. Keep request logging off.

The app checks `GET /health` without any spot details when the share dialog opens. A 204 enables the postcard link. Otherwise it offers a labelled Apple Maps pin. The PNG and the preview use the same GitHub Pages illustration from `icons/share-*.jpg`. Every San Francisco neighborhood uses its own scene keyed by the neighborhood slug from `js/app.js`. Other places use their region’s scene. A pin outside the named places keeps the Bay Area or Las Vegas fallback. For a new San Francisco neighborhood in `data/geo.js`, add `icons/share-<slug>.jpg` at 1200 × 630 and add the slug and its alt text to `ART_ALT` in `helper/share-helper.mjs`. The optional photo is only drawn into the exported PNG on the device.

Run `node --test tools/share-page-test.cjs` locally. For release, after the Pages deployment includes the artwork, restrict the GitHub Actions environment `place-previews` to main. Provide `CLOUDFLARE_ACCOUNT_ID` and a temporary `CLOUDFLARE_API_TOKEN` with Workers Scripts Edit for the account. Run **Deploy place previews** on main and revoke the temporary token after deployment. Verify the host in `js/sync-config.js`, then test a public landmark link in Messages.
