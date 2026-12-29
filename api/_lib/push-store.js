'use strict';
const crypto = require('crypto');
const { cleanString, clampNumber } = require('./http');

const INDEX_KEY = 'dua:push:index';
const subKey = (id) => `dua:push:sub:${id}`;
const sentKey = (id, eventId) => `dua:push:sent:${id}:${eventId}`;

function pushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY &&
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function redis(commands) {
  const url = process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '');
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commands), signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`Upstash request failed (${res.status})`);
  const data = await res.json();
  return data.map((r) => {
    if (r.error) throw new Error(`Upstash error: ${r.error}`);
    return r.result;
  });
}

function subscriptionId(endpoint) {
  return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 40);
}

const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

function sanitizeSettings(input = {}) {
  const n = (input && typeof input === 'object') ? input : {};
  const perPrayer = {};
  for (const p of PRAYERS) perPrayer[p] = n.perPrayer ? n.perPrayer[p] !== false : true;
  return {
    master: n.master !== false,
    perPrayer,
    atTime: n.atTime !== false,
    minutesBefore: [0, 5, 10, 15, 30].includes(Number(n.minutesBefore)) ? Number(n.minutesBefore) : 0,
    sahri: n.sahri !== false,
    iftar: n.iftar !== false,
    sound: n.sound !== false,
    vibration: n.vibration !== false,
    language: n.language === 'en' ? 'en' : 'bn'
  };
}

function sanitizeSubscriptionPayload(body = {}) {
  const sub = body.subscription || {};
  const endpoint = cleanString(sub.endpoint, 2000);
  const p256dh = cleanString(sub.keys && sub.keys.p256dh, 500);
  const auth = cleanString(sub.keys && sub.keys.auth, 500);
  if (!endpoint.startsWith('https://') || !p256dh || !auth) return null;
  const timezone = cleanString(body.timezone, 80) || 'Asia/Dhaka';
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }); } catch { return null; }
  return {
    subscription: { endpoint, keys: { p256dh, auth } },
    timezone,
    // Rounded to ~100m: enough for prayer times, less precise than raw GPS.
    latitude: Math.round(clampNumber(body.latitude, -90, 90, 24.851) * 1000) / 1000,
    longitude: Math.round(clampNumber(body.longitude, -180, 180, 89.371) * 1000) / 1000,
    method: Math.round(clampNumber(body.method, 0, 23, 1)),
    school: Number(body.school) === 0 ? 0 : 1,
    settings: sanitizeSettings(body.settings),
    updatedAt: new Date().toISOString()
  };
}

async function saveSubscription(record) {
  const id = subscriptionId(record.subscription.endpoint);
  await redis([
    ['SET', subKey(id), JSON.stringify(record)],
    ['SADD', INDEX_KEY, id]
  ]);
  return id;
}

async function deleteSubscription(endpoint) {
  const id = subscriptionId(endpoint);
  await redis([
    ['DEL', subKey(id)],
    ['SREM', INDEX_KEY, id]
  ]);
  return id;
}

async function listSubscriptions() {
  const [ids] = await redis([['SMEMBERS', INDEX_KEY]]);
  if (!ids || !ids.length) return [];
  const [values] = await redis([['MGET', ...ids.map(subKey)]]);
  const out = [];
  (values || []).forEach((v, i) => {
    if (!v) return;
    try { out.push({ id: ids[i], ...JSON.parse(v) }); } catch { /* skip corrupt */ }
  });
  return out;
}

/** Returns true only the first time this event is claimed (dedupe across cron runs). */
async function claimSend(id, eventId) {
  const [result] = await redis([['SET', sentKey(id, eventId), '1', 'NX', 'EX', 172800]]);
  return result === 'OK';
}

module.exports = {
  PRAYERS, pushConfigured, redis, subscriptionId, sanitizeSettings,
  sanitizeSubscriptionPayload, saveSubscription, deleteSubscription,
  listSubscriptions, claimSend
};
