// Where the hosted site keeps the shared logbook: a Firebase Realtime Database, one record per secret key.
// Leave databaseURL empty to keep the log in this browser only.
// videoURL: the video helper (helper/video-helper.js, an https address); empty keeps videos off.
window.SYNC_CONFIG = { databaseURL: 'https://seven-by-seven-78f8f-default-rtdb.firebaseio.com', videoURL: location.origin === 'https://deepak-or1.github.io' ? 'https://sbs-video.deepak-d-or1.workers.dev' : '' };
// The notification sender (helper/push-helper.js, an https address); empty keeps notifications off.
window.SYNC_CONFIG.pushURL = location.origin === 'https://deepak-or1.github.io' ? 'https://sbs-push.deepak-d-or1.workers.dev' : '';
// The public postcard page. If unavailable, share a labelled Maps pin instead.
window.SYNC_CONFIG.shareURL = 'https://sbs-share.deepak-d-or1.workers.dev';
