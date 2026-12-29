'use strict';
const { sendJson, readJsonBody, methodGuard } = require('../_lib/http');
const { pushConfigured, sanitizeSubscriptionPayload, saveSubscription } = require('../_lib/push-store');

module.exports = async function handler(req, res) {
  if (!methodGuard(req, res, ['POST'])) return;
  if (!pushConfigured()) {
    return sendJson(res, 503, { ok: false, configured: false, error: 'Push server not configured yet. Open-app reminders still work. See README for VAPID + Upstash setup.' });
  }
  try {
    const body = await readJsonBody(req, 16384);
    const record = sanitizeSubscriptionPayload(body);
    if (!record) return sendJson(res, 400, { ok: false, error: 'Invalid push subscription or timezone.' });
    await saveSubscription(record);
    return sendJson(res, 200, { ok: true, message: 'Subscribed. Prayer-time push is on for this device.' });
  } catch (err) {
    return sendJson(res, err.status || 500, { ok: false, error: 'Could not save subscription. Please try again.' });
  }
};
