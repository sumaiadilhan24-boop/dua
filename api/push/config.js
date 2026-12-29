'use strict';
const { sendJson, methodGuard } = require('../_lib/http');
const { pushConfigured } = require('../_lib/push-store');

module.exports = async function handler(req, res) {
  if (!methodGuard(req, res, ['GET'])) return;
  const configured = pushConfigured();
  sendJson(res, 200, {
    ok: true,
    configured,
    // The VAPID public key is public by design; the private key never leaves the server.
    vapidPublicKey: configured ? process.env.VAPID_PUBLIC_KEY : null,
    message: configured ? 'Push server is configured.' : 'Push server not configured yet. See README: set VAPID keys, Upstash Redis and CRON_SECRET in Vercel.'
  });
};
