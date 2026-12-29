'use strict';
/* Automated checks: data integrity, syntax, API graceful errors, push due logic. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log('✓', name); };

// 1. Dua data
const duas = JSON.parse(fs.readFileSync(path.join(root, 'public/data/duas.json'), 'utf8'));
check('116 duas, unique slugs', () => {
  assert.strictEqual(duas.length, 116);
  assert.strictEqual(new Set(duas.map((d) => d.slug)).size, 116);
});
check('every dua has required fields', () => {
  for (const d of duas) {
    for (const f of ['slug', 'titleBn', 'titleEn', 'category', 'arabic', 'pronunciationBn', 'meaningBn', 'source']) {
      assert.ok(d[f], `${d.slug} missing ${f}`);
    }
    assert.ok(Array.isArray(d.alsoCategories), d.slug);
  }
});
check('category counts incl. cross-listing', () => {
  const counts = {};
  for (const d of duas) {
    counts[d.category] = (counts[d.category] || 0) + 1;
    for (const c of d.alsoCategories) counts[c] = (counts[c] || 0) + 1;
  }
  assert.deepStrictEqual(counts, {
    regular: 24, 'wudu-prayer': 16, 'morning-evening': 14, protection: 14, forgiveness: 11,
    'after-namaz': 7, 'before-sleep': 9, 'baby-children': 7, 'parents-family': 8,
    'rizq-success': 9, 'sickness-difficulty': 10, travel: 6, 'after-fajr': 7, ramadan: 4
  });
});
check('routine slugs all exist', () => {
  const app = fs.readFileSync(path.join(root, 'public/js/app.js'), 'utf8');
  const routineBlock = app.match(/const ROUTINE = \[([\s\S]*?)\n\];/)[1];
  const slugs = [...routineBlock.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1])
    .filter((s) => !['after-fajr', 'morning', 'after-namaz', 'evening'].includes(s));
  const known = new Set(duas.map((d) => d.slug));
  for (const slug of slugs) assert.ok(known.has(slug), 'routine slug missing: ' + slug);
  assert.strictEqual(new Set(slugs).size, 27);
});

// 2. Syntax of all JS
check('JS syntax (app, sw, api, scripts)', () => {
  const files = [
    'public/js/app.js', 'public/sw.js', 'api/ai-add.js', 'api/_lib/http.js', 'api/_lib/push-store.js',
    'api/push/config.js', 'api/push/subscribe.js', 'api/push/unsubscribe.js', 'api/push/cron.js',
    'scripts/dev-server.js'
  ];
  for (const f of files) execFileSync(process.execPath, ['--check', path.join(root, f)]);
});
check('JSON files valid', () => {
  for (const f of ['package.json', 'vercel.json', 'public/manifest.webmanifest']) {
    JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(root, 'public', icon.src)), 'icon missing ' + icon.src);
  }
});
check('no owner API key / secrets in project', () => {
  const scan = ['public/js/app.js', 'api/ai-add.js', 'README.md', '.env.example'];
  for (const f of scan) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(text), f + ' contains a Google key');
    assert.ok(!/sk-[0-9A-Za-z]{20,}/.test(text), f + ' contains an OpenAI key');
  }
});
check('vercel.json has no Hobby-breaking cron', () => {
  const v = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(!v.crons, 'default vercel.json must not include crons');
  assert.strictEqual(v.outputDirectory, 'public');
});

// 3. API graceful behaviour without env
function mockRes() {
  return {
    statusCode: 200, headers: {}, body: '',
    setHeader(k, v) { this.headers[k] = v; },
    end(body) { this.body = body || ''; }
  };
}
async function runAsync() {
  delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.CRON_SECRET;

  const config = require('../api/push/config');
  let res = mockRes();
  await config({ method: 'GET', headers: {} }, res);
  assert.strictEqual(JSON.parse(res.body).configured, false);
  passed += 1; console.log('✓ push config graceful without env');

  const subscribe = require('../api/push/subscribe');
  res = mockRes();
  await subscribe({ method: 'POST', headers: {}, body: {} }, res);
  assert.strictEqual(res.statusCode, 503);
  passed += 1; console.log('✓ push subscribe 503 without env');

  const cron = require('../api/push/cron');
  res = mockRes();
  await cron({ method: 'GET', headers: {} }, res);
  assert.strictEqual(res.statusCode, 503);
  process.env.CRON_SECRET = 'test-secret';
  res = mockRes();
  await cron({ method: 'GET', headers: {} }, res);
  assert.strictEqual(res.statusCode, 401);
  res = mockRes();
  await cron({ method: 'GET', headers: { authorization: 'Bearer test-secret' } }, res);
  assert.strictEqual(res.statusCode, 503); // push not configured
  delete process.env.CRON_SECRET;
  passed += 1; console.log('✓ push cron auth + graceful without env');

  const aiAdd = require('../api/ai-add');
  res = mockRes();
  await aiAdd({ method: 'POST', headers: {}, body: { provider: 'gemini', query: 'test' } }, res);
  assert.strictEqual(res.statusCode, 400);
  assert.match(JSON.parse(res.body).error, /own API key/);
  res = mockRes();
  await aiAdd({ method: 'GET', headers: {} }, res);
  assert.strictEqual(res.statusCode, 405);
  passed += 1; console.log('✓ AI-add locked without user key, method guard');

  // 4. Push due-event logic
  const { dueEvents, parseMinutes, localParts } = cron._test;
  const sub = {
    settings: {
      master: true, perPrayer: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true },
      atTime: true, minutesBefore: 10, sahri: true, iftar: true, sound: true, vibration: true, language: 'bn'
    }
  };
  const timings = { Fajr: '05:25', Dhuhr: '12:04', Asr: '15:47', Maghrib: '17:23', Isha: '18:44', Imsak: '05:15' };
  assert.strictEqual(parseMinutes('17:23'), 17 * 60 + 23);
  const atFajr = dueEvents(sub, timings, { date: '2026-12-29', minutes: 5 * 60 + 25 });
  assert.ok(atFajr.some((e) => e.key === 'Fajr' && e.kind === 'at'));
  const beforeFajr = dueEvents(sub, timings, { date: '2026-12-29', minutes: 5 * 60 + 15 });
  assert.ok(beforeFajr.some((e) => e.key === 'Fajr' && e.kind === 'before'));
  assert.ok(beforeFajr.some((e) => e.key === 'Imsak'));
  const none = dueEvents(sub, timings, { date: '2026-12-29', minutes: 9 * 60 });
  assert.strictEqual(none.length, 0);
  const parts = localParts('Asia/Dhaka', new Date('2026-12-29T00:00:00Z'));
  assert.strictEqual(parts.date, '2026-12-29');
  assert.strictEqual(parts.minutes, 360);
  passed += 1; console.log('✓ push due-event + timezone logic');

  // 5. Qibla sanity (Dhaka ≈ 277.6°)
  const qibla = (lat, lon) => {
    const kaabaLat = 21.4225 * Math.PI / 180; const kaabaLon = 39.8262 * Math.PI / 180;
    const phi = lat * Math.PI / 180; const dLon = kaabaLon - lon * Math.PI / 180;
    const y = Math.sin(dLon);
    const x = Math.cos(phi) * Math.tan(kaabaLat) - Math.sin(phi) * Math.cos(dLon);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  };
  assert.ok(Math.abs(qibla(23.81, 90.41) - 277.6) < 1.5);
  passed += 1; console.log('✓ Qibla bearing sanity (Dhaka ≈ 278°)');

  console.log(`\nAll ${passed} checks passed.`);
}
runAsync().catch((err) => { console.error('✗', err); process.exit(1); });
