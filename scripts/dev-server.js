'use strict';
/* Local dev server: serves public/ and runs api/ handlers like Vercel.
   Usage: npm start  (then open http://localhost:3000)
   Env vars for push testing can be passed inline, e.g.
   VAPID_PUBLIC_KEY=... npm start   (never commit real secrets). */
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const publicDir = path.join(root, 'public');
const port = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

const apiRoutes = {
  '/api/ai-add': '../api/ai-add',
  '/api/push/config': '../api/push/config',
  '/api/push/subscribe': '../api/push/subscribe',
  '/api/push/unsubscribe': '../api/push/unsubscribe',
  '/api/push/cron': '../api/push/cron'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (apiRoutes[url.pathname]) {
    try {
      const handler = require(apiRoutes[url.pathname]);
      await handler(req, res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: 'Local API error: ' + err.message }));
    }
    return;
  }
  let filePath = path.join(publicDir, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!filePath.startsWith(publicDir)) { res.statusCode = 403; res.end('Forbidden'); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      // SPA fallback
      fs.readFile(path.join(publicDir, 'index.html'), (err2, index) => {
        if (err2) { res.statusCode = 404; res.end('Not found'); return; }
        res.setHeader('Content-Type', MIME['.html']);
        res.end(index);
      });
      return;
    }
    res.setHeader('Content-Type', MIME[path.extname(filePath)] || 'application/octet-stream');
    if (url.pathname === '/sw.js') res.setHeader('Cache-Control', 'no-cache');
    res.end(data);
  });
});

server.listen(port, () => {
  console.log(`Dua App dev server: http://localhost:${port}`);
});
