'use strict';
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const fs = require('node:fs');
const path = require('node:path');
const scrypt = promisify(crypto.scrypt),
  CATALOG = require('./catalog.json');
const {
  RULES,
  day,
  exact,
  AppError,
  fail,
  initial,
  daily,
  ensureCare,
  reduce,
} = require('../shared/rules.js');
const SESSION_MS = 7 * 86400000;
const PARAMS = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
class GameService {
  constructor({ filename = ':memory:', now = Date.now } = {}) {
    this.now = now;
    this.hashJobs = 0;
    this.dummySalt = '00'.repeat(16);
    if (filename !== ':memory:')
      fs.mkdirSync(path.dirname(path.resolve(filename)), {
        recursive: true,
        mode: 0o700,
      });
    this.db = new DatabaseSync(filename);
    this.db.exec(
      'PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;',
    );
    this.db.exec(`
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,password TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS games(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,revision INTEGER NOT NULL,state TEXT NOT NULL,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
 CREATE TABLE IF NOT EXISTS commands(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,request_id TEXT NOT NULL,fingerprint TEXT NOT NULL,type TEXT NOT NULL,effects TEXT NOT NULL,revision INTEGER NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,request_id));
 CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,reset_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS wechat_identities(app_id TEXT NOT NULL,open_id TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(app_id,open_id));
 PRAGMA user_version=1;`);
    if (filename !== ':memory:') fs.chmodSync(filename, 0o600);
  }
  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  limit(key, max = 20, windowMs = 600000) {
    const now = this.now();
    const row = this.db.prepare('SELECT * FROM limits WHERE key=?').get(key);
    if (row && row.reset_at > now && row.count >= max)
      fail(429, 'RATE_LIMIT', '操作较频繁，请稍后再试', {
        retryAfter: Math.ceil((row.reset_at - now) / 1000),
      });
    if (!row || row.reset_at <= now)
      this.db
        .prepare(
          'INSERT INTO limits VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET count=excluded.count,reset_at=excluded.reset_at',
        )
        .run(key, 1, now + windowMs);
    else
      this.db.prepare('UPDATE limits SET count=count+1 WHERE key=?').run(key);
  }
  credentials(username, password) {
    if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,24}$/.test(username))
      fail(400, 'INVALID_USERNAME', '账号需为 3—24 位字母、数字或下划线');
    if (
      typeof password !== 'string' ||
      password.length < 10 ||
      password.length > 128
    )
      fail(400, 'INVALID_PASSWORD', '密码需为 10—128 个字符');
    return username.toLowerCase();
  }
  async derive(password, salt) {
    if (this.hashJobs >= 2) fail(503, 'AUTH_BUSY', '登录服务忙，请稍后再试');
    this.hashJobs++;
    try {
      return await scrypt(password, salt, 64, PARAMS);
    } finally {
      this.hashJobs--;
    }
  }
  async hash(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    return JSON.stringify({
      salt,
      hash: (await this.derive(password, salt)).toString('hex'),
      N: PARAMS.N,
      r: 8,
      p: 1,
    });
  }
  async verify(password, record) {
    const r = record
      ? JSON.parse(record)
      : { salt: this.dummySalt, hash: '00'.repeat(64) };
    const result = await this.derive(password, r.salt);
    return crypto.timingSafeEqual(result, Buffer.from(r.hash, 'hex'));
  }
  newSession(user) {
    const token = crypto.randomBytes(32).toString('base64url'),
      expiresAt = this.now() + SESSION_MS;
    this.db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(this.now());
    this.db
      .prepare('INSERT INTO sessions VALUES(?,?,?)')
      .run(sha(token), user.id, expiresAt);
    return { token, expiresAt, user: { id: user.id, username: user.username } };
  }
  async register(username, password, ip) {
    const normalized = this.credentials(username, password);
    this.limit('register:' + sha(ip), 8, 3600000);
    if (this.db.prepare('SELECT 1 FROM users WHERE username=?').get(normalized))
      fail(409, 'USERNAME_TAKEN', '这个账号已被使用');
    const hash = await this.hash(password);
    return this.tx(() => {
      if (
        this.db.prepare('SELECT 1 FROM users WHERE username=?').get(normalized)
      )
        fail(409, 'USERNAME_TAKEN', '这个账号已被使用');
      const user = { id: crypto.randomUUID(), username: normalized };
      this.db
        .prepare('INSERT INTO users VALUES(?,?,?,?)')
        .run(user.id, normalized, hash, this.now());
      this.db
        .prepare('INSERT INTO games VALUES(?,?,?,?)')
        .run(user.id, 0, JSON.stringify(initial(this.now())), this.now());
      return this.newSession(user);
    });
  }
  async login(username, password, ip) {
    const normalized = this.credentials(username, password);
    this.limit('login-ip:' + sha(ip), 30);
    this.limit('login-user:' + sha(normalized), 15);
    const user = this.db
      .prepare('SELECT * FROM users WHERE username=?')
      .get(normalized);
    if (!(await this.verify(password, user?.password)))
      fail(401, 'INVALID_CREDENTIALS', '账号或密码不正确');
    return this.newSession(user);
  }
  async wechatLogin(appId, openId) {
    if (
      typeof appId !== 'string' ||
      typeof openId !== 'string' ||
      !appId ||
      !openId
    )
      fail(401, 'WECHAT_LOGIN_FAILED', '微信登录未完成');
    const find = () =>
      this.db
        .prepare(
          'SELECT u.* FROM wechat_identities w JOIN users u ON u.id=w.user_id WHERE w.app_id=? AND w.open_id=?',
        )
        .get(appId, openId);
    const existing = find();
    if (existing) return this.newSession(existing);
    const password = await this.hash(crypto.randomBytes(32).toString('hex'));
    return this.tx(() => {
      const concurrent = find();
      if (concurrent) return this.newSession(concurrent);
      const user = {
        id: crypto.randomUUID(),
        username: 'wx_' + crypto.randomBytes(10).toString('hex'),
      };
      this.db
        .prepare('INSERT INTO users VALUES(?,?,?,?)')
        .run(user.id, user.username, password, this.now());
      this.db
        .prepare('INSERT INTO games VALUES(?,?,?,?)')
        .run(user.id, 0, JSON.stringify(initial(this.now())), this.now());
      this.db
        .prepare('INSERT INTO wechat_identities VALUES(?,?,?)')
        .run(appId, openId, user.id);
      return this.newSession(user);
    });
  }
  authenticate(token) {
    if (typeof token !== 'string' || token.length > 100)
      fail(401, 'UNAUTHENTICATED', '请先登录');
    const row = this.db
      .prepare(
        'SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',
      )
      .get(sha(token), this.now());
    if (!row) fail(401, 'UNAUTHENTICATED', '登录已过期，请重新登录');
    return { id: row.id, username: row.username };
  }
  logout(token) {
    if (token)
      this.db
        .prepare('DELETE FROM sessions WHERE token_hash=?')
        .run(sha(token));
  }
  snapshot(userId) {
    return this.tx(() => {
      const row = this.db
        .prepare('SELECT * FROM games WHERE user_id=?')
        .get(userId);
      if (!row) fail(401, 'UNAUTHENTICATED', '账号不存在');
      const state = JSON.parse(row.state);
      let revision = row.revision;
      const migrated = ensureCare(state),
        newDay = daily(state, this.now());
      if (migrated || newDay) {
        revision++;
        this.db
          .prepare(
            'UPDATE games SET revision=?,state=?,updated_at=? WHERE user_id=?',
          )
          .run(revision, JSON.stringify(state), this.now(), userId);
      }
      return {
        state,
        revision,
        serverTime: this.now(),
        updatedAt: revision === row.revision ? row.updated_at : this.now(),
        rules: RULES,
      };
    });
  }
  execute(userId, body) {
    exact(body, ['requestId', 'expectedRevision', 'type', 'payload']);
    if (
      typeof body.requestId !== 'string' ||
      !/^[a-zA-Z0-9_-]{16,80}$/.test(body.requestId) ||
      !Number.isSafeInteger(body.expectedRevision) ||
      body.expectedRevision < 0 ||
      typeof body.type !== 'string'
    )
      fail(400, 'INVALID_COMMAND', '缺少请求标识或存档版本');
    const fingerprint = sha(
      JSON.stringify({
        type: body.type,
        payload: body.payload,
        expectedRevision: body.expectedRevision,
      }),
    );
    const receipt = this.tx(() => {
      const previous = this.db
        .prepare('SELECT * FROM commands WHERE user_id=? AND request_id=?')
        .get(userId, body.requestId);
      if (previous) {
        if (previous.fingerprint !== fingerprint)
          fail(409, 'REQUEST_REUSED', '请求标识不能用于另一操作');
        return {
          effects: JSON.parse(previous.effects),
          committedRevision: previous.revision,
          replayed: true,
        };
      }
      this.limit('command:' + userId, 120, 60000);
      const row = this.db
        .prepare('SELECT * FROM games WHERE user_id=?')
        .get(userId);
      if (!row) fail(401, 'UNAUTHENTICATED', '账号不存在');
      if (body.expectedRevision !== row.revision)
        fail(409, 'REVISION_CONFLICT', '另一设备已更新进度，请刷新后重试');
      const state = JSON.parse(row.state);
      daily(state, this.now());
      const effects = reduce(
          state,
          body.type,
          body.payload,
          this.now(),
          crypto.randomUUID,
        ),
        revision = row.revision + 1;
      this.db
        .prepare(
          'UPDATE games SET revision=?,state=?,updated_at=? WHERE user_id=?',
        )
        .run(revision, JSON.stringify(state), this.now(), userId);
      this.db
        .prepare('INSERT INTO commands VALUES(?,?,?,?,?,?,?)')
        .run(
          userId,
          body.requestId,
          fingerprint,
          body.type,
          JSON.stringify(effects),
          revision,
          this.now(),
        );
      return { effects, committedRevision: revision, replayed: false };
    });
    return { ...receipt, ...this.snapshot(userId) };
  }
  async changePassword(user, currentPassword, newPassword) {
    this.credentials(user.username, currentPassword);
    this.credentials(user.username, newPassword);
    this.limit('sensitive:' + user.id, 8);
    const record = this.db
      .prepare('SELECT password FROM users WHERE id=?')
      .get(user.id);
    if (!record || !(await this.verify(currentPassword, record.password)))
      fail(401, 'INVALID_CREDENTIALS', '当前密码不正确');
    const hash = await this.hash(newPassword);
    return this.tx(() => {
      this.db
        .prepare('UPDATE users SET password=? WHERE id=?')
        .run(hash, user.id);
      this.db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
      return this.newSession(user);
    });
  }
  async deleteAccount(user, password, confirmation) {
    if (confirmation !== 'DELETE')
      fail(400, 'CONFIRM_REQUIRED', '请确认删除账号');
    this.credentials(user.username, password);
    this.limit('sensitive:' + user.id, 8);
    const row = this.db
      .prepare('SELECT password FROM users WHERE id=?')
      .get(user.id);
    if (!row || !(await this.verify(password, row.password)))
      fail(401, 'INVALID_CREDENTIALS', '密码不正确');
    this.db.prepare('DELETE FROM users WHERE id=?').run(user.id);
  }
  close() {
    this.db.close();
  }
}
module.exports = {
  GameService,
  AppError,
  RULES,
  CATALOG,
  initial,
  day,
  SESSION_MS,
};
