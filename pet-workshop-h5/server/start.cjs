'use strict';
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { GameService } = require('./service.cjs');
const { createApplication } = require('./app.cjs');
const { createWechatExchange } = require('./wechat.cjs');

const port = Number(process.env.PORT || 8767),
  host = process.env.BIND_HOST || process.env.HOST || '127.0.0.1',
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

function collectLanIps() {
  const ips = [];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    for (const info of entries || []) {
      if (
        info.family === 'IPv4' &&
        !info.internal &&
        !info.address.startsWith('169.254.')
      ) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

const allowedOrigins = [origin];
const lanIps = !production && host === '0.0.0.0' ? collectLanIps() : [];
if (!production) {
  allowedOrigins.push(`http://127.0.0.1:${port}`, `http://localhost:${port}`);
  for (const ip of lanIps) {
    allowedOrigins.push(`http://${ip}:${port}`);
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const item of process.env.ALLOWED_ORIGINS.split(',')) {
      const trimmed = item.trim();
      if (trimmed) allowedOrigins.push(trimmed);
    }
  }
}

process.umask(0o077);
const root = path.resolve(__dirname, '..'),
  dataDir = path.resolve(
    process.env.DATA_DIR || path.join(root, '.local-data'),
  );
const service = new GameService({
  filename: path.join(dataDir, 'game.sqlite'),
});
const dispatch = createApplication({
  service,
  origin,
  allowedOrigins: production ? [origin] : allowedOrigins,
  staticRoot: root,
  secure: production,
  cookieName: 'lp_session_classic',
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
server.listen(port, host, () => {
  const lanLine =
    lanIps.length > 0
      ? `\nLAN (iPhone/Mobile): ${lanIps.map((ip) => `http://${ip}:${port}`).join(', ')}`
      : '';
  console.log(
    `Little Paw Days v${require('../package.json').version}: ${origin}${lanLine}\nDatabase: ${path.join(dataDir, 'game.sqlite')}\nPress Ctrl+C to stop.`,
  );
});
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
