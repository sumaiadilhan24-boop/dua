'use strict';
const { sendJson, readJsonBody, methodGuard, cleanString } = require('../_lib/http');
const { pushConfigured, deleteSubscription } = require('../_lib/push-store');

module.exports = async function handler(req, res) {
  if (!methodGuard(req, res, ['POST'])) return;
  if (!pushConfigured()) return sendJson(res, 200, { ok: true, configured: false, message: 'Push server not configured; nothing to remove.' });
  try {
    const body = await readJsonBody(req, 4096);
    const endpoint = cleanString(body.endpoint, 2000);
    if (!endpoint) return sendJson(res, 400, { ok: false, error: 'Missing subscription endpoint.' });
    await deleteSubscription(endpoint);
    return sendJson(res, 200, { ok: true, message: 'Unsubscribed. Server copy of this device subscription was removed.' });
  } catch (err) {
    return sendJson(res, err.status || 500, { ok: false, error: 'Could not unsubscribe. Please try again.' });
  }
};
