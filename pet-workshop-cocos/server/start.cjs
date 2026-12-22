'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { GameService } = require('./service.cjs');
const { createApplication } = require('./app.cjs');
const { createWechatExchange } = require('./wechat.cjs');
const port = Number(process.env.PORT || 8765),
  host = process.env.HOST || '127.0.0.1',
  production = process.env.NODE_ENV === 'production';
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error('PORT must be 1..65535');
if (
  production &&
  (!process.env.PUBLIC_ORIGIN ||
    !process.env.PUBLIC_ORIGIN.startsWith('https://') ||
    !process.env.DATA_DIR)
)
  throw Error(
    'Production requires HTTPS PUBLIC_ORIGIN and persistent DATA_DIR',
  );
const origin = process.env.PUBLIC_ORIGIN || `http://127.0.0.1:${port}`;
if (new URL(origin).origin !== origin)
  throw Error(
    'PUBLIC_ORIGIN must be an exact origin, without trailing slash/path',
  );
process.umask(0o077);
const root = path.resolve(__dirname, '..'),
  dataDir = path.resolve(
    process.env.DATA_DIR || path.join(root, '.local-data'),
  );
const service = new GameService({
  filename: path.join(dataDir, 'game.sqlite'),
});
const previewOrigins =
  !production && ['localhost', '127.0.0.1'].includes(host)
    ? 'http://localhost:7456,http://127.0.0.1:7456'
    : '';
const webOrigins = (process.env.WEB_CLIENT_ORIGINS ?? previewOrigins)
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
for (const value of webOrigins) {
  const parsed = new URL(value);
  if (parsed.origin !== value || (production && parsed.protocol !== 'https:'))
    throw Error(
      'WEB_CLIENT_ORIGINS must contain exact origins; HTTPS required in production',
    );
}
const dispatch = createApplication({
  service,
  origin,
  staticRoot: root,
  secure: production,
  webOrigins,
  wechat: createWechatExchange({
    appId: process.env.WX_APP_ID,
    secret: process.env.WX_APP_SECRET,
  }),
});
const server = http.createServer(async (req, res) => {
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8192) {
        res.writeHead(413, {
          'Content-Type': 'application/json',
          Connection: 'close',
        });
        res.end('{"error":{"code":"BODY_TOO_LARGE","message":"请求过大"}}');
        return;
      }
      chunks.push(chunk);
    }
    const result = await dispatch({
      method: req.method,
      url: req.url,
      headers: req.headers,
      ip: req.socket.remoteAddress || 'unknown',
      body: Buffer.concat(chunks).toString('utf8'),
    });
    res.writeHead(result.status, result.headers);
    res.end(result.body);
  } catch (e) {
    if (!res.headersSent)
      res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end('{"error":{"code":"REQUEST_FAILED","message":"请求未完成"}}');
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;
server.on('error', (err) => {
  console.error('Server could not listen:', err.code);
  service.close();
  process.exitCode = 1;
});
server.listen(port, host, () =>
  console.log(
    `Little Paw Days v${require('../package.json').version}: ${origin}\nDatabase: ${path.join(dataDir, 'game.sqlite')}\nPress Ctrl+C to stop.`,
  ),
);
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close(() => {
    service.close();
    process.exitCode = 0;
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
