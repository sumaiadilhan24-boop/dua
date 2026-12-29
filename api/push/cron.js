'use strict';
/**
 * Sends due prayer-time Web Push notifications.
 * Call every minute from Vercel Cron (Pro) or an external scheduler with:
 *   Authorization: Bearer <CRON_SECRET>
 * Default vercel.json intentionally has no cron so Hobby deploys succeed.
 */
const { sendJson } = require('../_lib/http');
const { PRAYERS, pushConfigured, listSubscriptions, claimSend, deleteSubscription } = require('../_lib/push-store');

const NAMES = {
  Fajr: ['ফজর', 'Fajr'], Dhuhr: ['যোহর', 'Dhuhr'], Asr: ['আসর', 'Asr'],
  Maghrib: ['মাগরিব', 'Maghrib'], Isha: ['এশা', 'Isha'],
  Imsak: ['সাহরি শেষ', 'Sahri end'], Iftar: ['ইফতার', 'Iftar']
};

function localParts(timezone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(now).reduce((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    aladhanDate: `${parts.day}-${parts.month}-${parts.year}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute)
  };
}

function parseMinutes(timeStr) {
  const m = String(timeStr || '').match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function fmt12(minutes) {
  const h24 = Math.floor(minutes / 60) % 24;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 || 12;
  return `${h}:${String(minutes % 60).padStart(2, '0')} ${suffix}`;
}

async function fetchTimings(sub, aladhanDate) {
  const params = new URLSearchParams({
    latitude: String(sub.latitude), longitude: String(sub.longitude),
    method: String(sub.method), school: String(sub.school), timezonestring: sub.timezone
  });
  const res = await fetch(`https://api.aladhan.com/v1/timings/${aladhanDate}?${params}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`AlAdhan ${res.status}`);
  const data = await res.json();
  return data && data.data && data.data.timings;
}

function dueEvents(sub, timings, local) {
  const s = sub.settings || {};
  if (!s.master) return [];
  const events = [];
  const add = (key, timeStr, offset, kind) => {
    const at = parseMinutes(timeStr);
    if (at === null) return;
    const trigger = at - offset;
    // 4-minute catch-up window for scheduler delays; claimSend() dedupes.
    if (local.minutes >= trigger && local.minutes < trigger + 4) {
      events.push({ key, at, offset, kind, eventId: `${local.date}:${key}:${kind}:${offset}` });
    }
  };
  for (const prayer of PRAYERS) {
    if (s.perPrayer && s.perPrayer[prayer] === false) continue;
    if (s.atTime) add(prayer, timings[prayer], 0, 'at');
    if (s.minutesBefore > 0) add(prayer, timings[prayer], s.minutesBefore, 'before');
  }
  if (s.sahri) add('Imsak', timings.Imsak, 0, 'at');
  if (s.iftar) add('Iftar', timings.Maghrib, 0, 'at');
  return events;
}

function payloadFor(sub, event) {
  const en = sub.settings && sub.settings.language === 'en';
  const name = NAMES[event.key] ? NAMES[event.key][en ? 1 : 0] : event.key;
  const time = fmt12(event.at);
  const title = event.kind === 'before'
    ? (en ? `${name} in ${event.offset} minutes` : `${event.offset} মিনিট পর ${name}`)
    : (en ? `${name} time` : `${name}-এর সময় হয়েছে`);
  const body = en
    ? `${name} is at ${time}. Tap to open prayer times or mark namaz.`
    : `${name} ${time}-এ। নামাজের সময় দেখতে বা মার্ক করতে ট্যাপ করুন।`;
  return JSON.stringify({
    title, body,
    tag: `dua-${event.eventId}`,
    url: '/#/prayer',
    silent: !(sub.settings && sub.settings.sound),
    vibrate: Boolean(sub.settings && sub.settings.vibration)
  });
}

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return sendJson(res, 503, { ok: false, error: 'CRON_SECRET is not set on the server.' });
  const auth = req.headers.authorization || '';
  if (auth !== `Bearer ${secret}` && req.headers['x-cron-secret'] !== secret) {
    return sendJson(res, 401, { ok: false, error: 'Unauthorized' });
  }
  if (!pushConfigured()) {
    return sendJson(res, 503, { ok: false, configured: false, error: 'Push server not configured (VAPID/Upstash env missing).' });
  }
  const webpush = require('web-push');
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:dua-app@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  const summary = { subscriptions: 0, due: 0, sent: 0, skippedDuplicate: 0, removedExpired: 0, errors: 0 };
  try {
    const subs = await listSubscriptions();
    summary.subscriptions = subs.length;
    for (const sub of subs) {
      try {
        const local = localParts(sub.timezone);
        const timings = await fetchTimings(sub, local.aladhanDate);
        if (!timings) continue;
        for (const event of dueEvents(sub, timings, local)) {
          summary.due += 1;
          if (!(await claimSend(sub.id, event.eventId))) { summary.skippedDuplicate += 1; continue; }
          try {
            await webpush.sendNotification(sub.subscription, payloadFor(sub, event), { TTL: 3600, urgency: 'high' });
            summary.sent += 1;
          } catch (err) {
            if (err.statusCode === 404 || err.statusCode === 410) {
              await deleteSubscription(sub.subscription.endpoint);
              summary.removedExpired += 1;
            } else summary.errors += 1;
          }
        }
      } catch { summary.errors += 1; }
    }
    return sendJson(res, 200, { ok: true, ...summary });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: 'Push cron failed.', ...summary });
  }
};

// Exported for tests.
module.exports._test = { localParts, parseMinutes, dueEvents, payloadFor };
