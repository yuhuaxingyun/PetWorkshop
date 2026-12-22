'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { AppError, CATALOG, RULES, SESSION_MS } = require('./service.cjs');
const COOKIE = 'lp_session';
function createApplication({
  service,
  origin,
  staticRoot,
  secure = false,
  wechat = null,
  webOrigins = [],
}) {
  const allowedWebOrigins = new Set([origin, ...webOrigins]);
  const security = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    'Cache-Control': 'no-store',
  };
  if (secure) security['Strict-Transport-Security'] = 'max-age=31536000';
  const cookie = (token, age) =>
    `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
  const sessionCookie = (token) => cookie(token, Math.floor(SESSION_MS / 1000));
  return async function dispatch({
    method = 'GET',
    url = '/',
    headers = {},
    ip = 'local',
    body = '',
  }) {
    let extra = {};
    const allowedOrigin = allowedWebOrigins.has(headers.origin);
    if (allowedOrigin && headers.origin !== origin) {
      extra['Access-Control-Allow-Origin'] = headers.origin;
      extra['Access-Control-Allow-Credentials'] = 'true';
      extra.Vary = 'Origin';
    }
    try {
      let pathname = new URL(url, origin).pathname;
      if (method === 'OPTIONS' && pathname.startsWith('/api/')) {
        if (!allowedOrigin)
          throw new AppError(403, 'ORIGIN_FORBIDDEN', '请求来源未获允许');
        return {
          status: 204,
          headers: {
            ...security,
            ...extra,
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          },
          body: '',
        };
      }
      const nativePrefix = pathname.startsWith('/api/native/')
        ? '/api/native'
        : '/api/minigame';
      const native = pathname.startsWith(nativePrefix + '/');
      if (native) {
        const route = pathname.slice(nativePrefix.length);
        const allowed = [
          '/auth/wechat',
          '/auth/login',
          '/auth/logout',
          '/session',
          '/save',
          '/commands',
          '/config',
        ];
        if (nativePrefix === '/api/native')
          allowed.push(
            '/auth/register',
            '/auth/password',
            '/auth/delete',
            '/save/export',
          );
        if (nativePrefix === '/api/native' && route === '/auth/wechat')
          throw new AppError(
            404,
            'NOT_FOUND',
            'App 暂不提供微信授权登录，请使用原账号密码',
          );
        if (!allowed.includes(route))
          throw new AppError(404, 'NOT_FOUND', '接口不存在');
        pathname = '/api' + route;
      }
      if (pathname.startsWith('/api/')) {
        service.limit(
          'api-ip:' +
            require('node:crypto')
              .createHash('sha256')
              .update(ip)
              .digest('hex'),
          240,
          60000,
        );
        let data = {};
        if (method === 'POST') {
          if (!native && !allowedOrigin)
            throw new AppError(
              403,
              'ORIGIN_FORBIDDEN',
              '请求来源不匹配，请通过配置的游戏地址访问',
            );
          if (!/^application\/json(?:;|$)/i.test(headers['content-type'] || ''))
            throw new AppError(415, 'JSON_REQUIRED', '请使用 JSON 请求');
          if (Buffer.byteLength(body) > 8192)
            throw new AppError(413, 'BODY_TOO_LARGE', '请求过大');
          try {
            data = JSON.parse(body);
          } catch (e) {
            throw new AppError(400, 'INVALID_JSON', 'JSON 格式不正确');
          }
          if (!data || typeof data !== 'object' || Array.isArray(data))
            throw new AppError(400, 'INVALID_JSON', '请求必须为对象');
        } else if (method !== 'GET')
          throw new AppError(405, 'METHOD_NOT_ALLOWED', '不支持该请求方法');
        let result,
          status = 200;
        const exact = (fields) => {
          if (Object.keys(data).some((k) => !fields.includes(k)))
            throw new AppError(400, 'INVALID_FIELDS', '请求包含未允许字段');
        };
        const match = (headers.cookie || '')
          .split(';')
          .map((s) => s.trim())
          .find((s) => s.startsWith(COOKIE + '='));
        const token = native
          ? (/^Bearer ([A-Za-z0-9_-]{43})$/.exec(headers.authorization || '') ||
              [])[1]
          : match?.slice(COOKIE.length + 1);
        if (method === 'GET' && pathname === '/api/config')
          result = { catalog: CATALOG, rules: RULES };
        else if (
          native &&
          method === 'POST' &&
          pathname === '/api/auth/wechat'
        ) {
          exact(['code']);
          service.limit('wechat-login:' + ip, 20, 60000);
          if (!wechat)
            throw new AppError(
              503,
              'WECHAT_NOT_CONFIGURED',
              '服务端尚未配置微信登录',
            );
          if (
            typeof data.code !== 'string' ||
            !data.code ||
            data.code.length > 512
          )
            throw new AppError(400, 'INVALID_CODE', '微信登录凭证无效');
          const identity = await wechat(data.code);
          const auth = await service.wechatLogin(
            identity.appId,
            identity.openId,
          );
          result = {
            token: auth.token,
            expiresAt: auth.expiresAt,
            user: auth.user,
            ...service.snapshot(auth.user.id),
          };
        } else if (
          method === 'POST' &&
          ['/api/auth/register', '/api/auth/login'].includes(pathname)
        ) {
          exact(['username', 'password']);
          const auth = await service[
            pathname.endsWith('register') ? 'register' : 'login'
          ](data.username, data.password, ip);
          if (!native) extra['Set-Cookie'] = sessionCookie(auth.token);
          result = {
            ...(native ? { token: auth.token, expiresAt: auth.expiresAt } : {}),
            user: auth.user,
            expiresAt: auth.expiresAt,
            ...service.snapshot(auth.user.id),
          };
          status = pathname.endsWith('register') ? 201 : 200;
        } else if (method === 'POST' && pathname === '/api/auth/logout') {
          exact([]);
          service.logout(token);
          if (!native) extra['Set-Cookie'] = cookie('', 0);
          result = { ok: true };
        } else {
          const user = service.authenticate(token);
          if (method === 'GET' && pathname === '/api/session')
            result = { user, ...service.snapshot(user.id) };
          else if (method === 'GET' && pathname === '/api/save')
            result = { user, ...service.snapshot(user.id) };
          else if (method === 'GET' && pathname === '/api/save/export') {
            extra['Content-Disposition'] =
              'attachment; filename="little-paw-cloud-save.json"';
            result = {
              format: 'little-paw-export-v1',
              user: { username: user.username },
              ...service.snapshot(user.id),
            };
          } else if (method === 'POST' && pathname === '/api/commands')
            result = service.execute(user.id, data);
          else if (method === 'POST' && pathname === '/api/auth/password') {
            exact(['currentPassword', 'newPassword']);
            const auth = await service.changePassword(
              user,
              data.currentPassword,
              data.newPassword,
            );
            if (!native) extra['Set-Cookie'] = sessionCookie(auth.token);
            result = {
              ok: true,
              user: auth.user,
              ...(native
                ? { token: auth.token, expiresAt: auth.expiresAt }
                : {}),
            };
          } else if (method === 'POST' && pathname === '/api/auth/delete') {
            exact(['password', 'confirmation']);
            await service.deleteAccount(user, data.password, data.confirmation);
            if (!native) extra['Set-Cookie'] = cookie('', 0);
            result = { ok: true };
          } else throw new AppError(404, 'NOT_FOUND', '接口不存在');
        }
        return {
          status,
          headers: {
            ...security,
            ...extra,
            'Content-Type': 'application/json; charset=utf-8',
          },
          body: JSON.stringify(result),
        };
      }
      if (method !== 'GET' && method !== 'HEAD')
        throw new AppError(405, 'METHOD_NOT_ALLOWED', '不支持该请求方法');
      if (pathname === '/healthz')
        return {
          status: 200,
          headers: { ...security, 'Content-Type': 'application/json' },
          body: '{"status":"ok"}',
        };
      // Cocos Web output has a dedicated public directory. No project sources are served.
      if (['/', '/index.html', '/play'].includes(pathname))
        return {
          status: 308,
          headers: { ...security, Location: '/play/' },
          body: '',
        };
      if (pathname.startsWith('/play/')) {
        const publicDir = path.join(
          staticRoot,
          'cocos-client',
          'build',
          'web-mobile',
        );
        if (!fs.existsSync(path.join(publicDir, 'index.html')))
          throw new AppError(
            503,
            'COCOS_BUILD_REQUIRED',
            '请先使用 Creator 构建 web-mobile，再访问 /play/',
          );
        let relative;
        try {
          relative = decodeURIComponent(pathname.slice('/play'.length));
        } catch {
          throw new AppError(400, 'INVALID_PATH', '资源地址无效');
        }
        if (!relative || relative === '/') relative = '/index.html';
        if (
          relative.includes('\\') ||
          relative.split('/').some((part) => part.startsWith('.'))
        )
          throw new AppError(404, 'NOT_FOUND', '资源不存在');
        const file = path.resolve(publicDir, '.' + relative);
        const base = fs.realpathSync(publicDir);
        if (
          !fs.existsSync(file) ||
          !fs.statSync(file).isFile() ||
          !fs.realpathSync(file).startsWith(base + path.sep)
        )
          throw new AppError(404, 'NOT_FOUND', '资源不存在');
        const mime = {
          '.html': 'text/html; charset=utf-8',
          '.js': 'text/javascript; charset=utf-8',
          '.json': 'application/json',
          '.css': 'text/css',
          '.wasm': 'application/wasm',
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.bin': 'application/octet-stream',
          '.cconb': 'application/octet-stream',
          '.ccon': 'application/json',
          '.ttf': 'font/ttf',
          '.woff': 'font/woff',
          '.woff2': 'font/woff2',
          '.otf': 'font/otf',
          '.glb': 'model/gltf-binary',
          '.gltf': 'model/gltf+json',
          '.mp3': 'audio/mpeg',
          '.ogg': 'audio/ogg',
          '.ktx': 'image/ktx',
          '.ktx2': 'image/ktx2',
          '.astc': 'application/octet-stream',
        }[path.extname(file)];
        if (!mime) throw new AppError(404, 'NOT_FOUND', '资源不存在');
        return {
          status: 200,
          headers: {
            ...security,
            'Content-Type': mime,
            'Content-Security-Policy': security[
              'Content-Security-Policy'
            ].replace("script-src 'self'", "script-src 'self' 'unsafe-eval'"),
          },
          body: method === 'HEAD' ? '' : fs.readFileSync(file),
        };
      }
      // Explicit public allowlist: never expose the database, backups, tests or server source.
      let file, mime;
      if (/^\/prototypes\/[a-zA-Z0-9_-]+\.(svg|html)$/.test(pathname)) {
        file = path.join(staticRoot, 'docs', pathname.slice(1));
        mime = pathname.endsWith('.svg')
          ? 'image/svg+xml'
          : 'text/html; charset=utf-8';
      } else throw new AppError(404, 'NOT_FOUND', '页面不存在');
      if (!fs.existsSync(file))
        throw new AppError(404, 'NOT_FOUND', '页面不存在');
      return {
        status: 200,
        headers: { ...security, 'Content-Type': mime },
        body: method === 'HEAD' ? '' : fs.readFileSync(file),
      };
    } catch (e) {
      const known = e instanceof AppError;
      const status = known ? e.status : 500;
      const error = {
        code: known ? e.code : 'INTERNAL_ERROR',
        message: known ? e.message : '服务暂不可用，请稍后重试',
      };
      if (known && e.details?.retryAfter)
        extra['Retry-After'] = String(e.details.retryAfter);
      return {
        status,
        headers: {
          ...security,
          ...extra,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify({ error }),
      };
    }
  };
}
module.exports = { createApplication };
