import type {
  CatalogData,
  GameRules,
  GameState,
  MiniGameConfig,
  RulesModule,
  WxApi,
} from './types';

const { initial, daily, reduce, RULES } =
  require('../shared/rules.js') as RulesModule;
const CATALOG = require('../server/catalog.json') as CatalogData;

const LOCAL = 'lp-wx-local-v1';
const SESSION = 'lp-wx-session-v1';

const copy = <T>(data: T): T => JSON.parse(JSON.stringify(data));
const makeId = (): string =>
  'wx_' +
  Date.now().toString(36) +
  '_' +
  Math.random().toString(36).slice(2) +
  Math.random().toString(36).slice(2);

interface SessionRecord {
  token: string;
  expiresAt: number;
  user: { id: string; username?: string };
}

interface CloudSnapshot {
  state: GameState;
  revision: number;
  serverTime: number;
  updatedAt?: number;
  rules?: GameRules;
  effects?: { bread?: number; coins?: number; [key: string]: unknown };
  token?: string;
  expiresAt?: number;
  user?: { id: string; username?: string };
}

interface PendingCommand {
  requestId: string;
  expectedRevision: number;
  type: string;
  payload: Record<string, unknown>;
}

interface RequestError extends Error {
  status?: number;
  code?: string;
}

export class GameStore {
  wx: WxApi;
  config: MiniGameConfig;
  listeners: Array<() => void>;
  busy: boolean;
  pending: PendingCommand | null;
  session: SessionRecord | null;
  local: GameState;
  mode: 'local' | 'cloud' | 'offline';
  snapshot: CloudSnapshot | null;
  error: string;
  clock: number;

  constructor(wxApi: WxApi, config: MiniGameConfig) {
    this.wx = wxApi;
    this.config = config;
    this.listeners = [];
    this.busy = false;
    this.pending = null;
    this.session = (wxApi.getStorageSync(SESSION) as SessionRecord) || null;
    const local = wxApi.getStorageSync(LOCAL) as GameState | null;
    this.local =
      local &&
      local.version === 1 &&
      Array.isArray(local.owned) &&
      Array.isArray(local.placed) &&
      Number.isSafeInteger(local.coins)
        ? local
        : initial(Date.now());
    this.mode = this.session ? 'offline' : 'local';
    this.snapshot = this.session
      ? (wxApi.getStorageSync(
          'lp-wx-cache:' + this.session.user.id,
        ) as CloudSnapshot) || null
      : null;
    this.pending = this.session
      ? (wxApi.getStorageSync(this.outboxKey()) as PendingCommand) || null
      : null;
    this.error = '';
    this.clock = Date.now();
  }

  get state(): GameState {
    return this.snapshot?.state || this.local;
  }

  get cloud(): boolean {
    return !!this.session;
  }

  now(): number {
    return this.cloud && this.snapshot
      ? this.snapshot.serverTime + Math.max(0, Date.now() - this.clock)
      : Date.now();
  }

  status(): string {
    if (this.error) return this.error;
    if (this.busy) return '正在同步…';
    if (this.pending) return '操作结果待确认，请重试同步';
    if (this.mode === 'offline') return '云存档未连接，操作已暂停';
    return this.cloud ? '微信云存档已连接' : '本地试玩 · 未连接云端';
  }

  subscribe(callback: () => void): void {
    this.listeners.push(callback);
  }

  changed(): void {
    for (const fn of this.listeners) fn();
  }

  outboxKey(): string {
    return 'lp-wx-outbox:' + this.session!.user.id;
  }

  accept(data: CloudSnapshot): void {
    this.snapshot = data;
    this.clock = Date.now();
    this.mode = 'cloud';
    this.error = '';
    // Cache game state only; the token lives in the separate session record.
    const { state, revision, serverTime, updatedAt, rules } = data;
    this.wx.setStorageSync('lp-wx-cache:' + this.session!.user.id, {
      state,
      revision,
      serverTime,
      updatedAt,
      rules,
    });
    this.changed();
  }

  request(path: string, method = 'GET', data?: unknown): Promise<any> {
    const origin = this.config.apiOrigin.replace(/\/$/, '');
    const allowed =
      /^https:\/\/[^/?#]+$/.test(origin) ||
      (this.config.allowLocalHttp &&
        /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin));
    if (!allowed)
      return Promise.reject(new Error('请先配置有效的 HTTPS 服务地址'));
    return new Promise((resolve, reject) => {
      this.wx.request({
        url: origin + '/api/minigame' + path,
        method,
        data,
        timeout: 10000,
        header: {
          'content-type': 'application/json',
          ...(this.session
            ? { Authorization: 'Bearer ' + this.session.token }
            : {}),
        },
        success: (res) => {
          if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data);
          else {
            const error: RequestError = new Error(
              res.data?.error?.message || '请求未完成',
            );
            error.status = res.statusCode;
            error.code = res.data?.error?.code;
            reject(error);
          }
        },
        fail: () => reject(new Error('网络未连接，操作结果可能尚未确认')),
      });
    });
  }

  async login(): Promise<any> {
    if (this.busy) return;
    if (this.session) return this.refresh();
    this.busy = true;
    this.error = '';
    this.changed();
    try {
      const code = await new Promise<string>((resolve, reject) =>
        this.wx.login({
          success: (res) =>
            res.code
              ? resolve(res.code)
              : reject(new Error('未获得微信登录凭证')),
          fail: () => reject(new Error('微信登录失败')),
        }),
      );
      const data = await this.request('/auth/wechat', 'POST', { code });
      this.session = {
        token: data.token,
        expiresAt: data.expiresAt,
        user: data.user,
      };
      this.wx.setStorageSync(SESSION, this.session);
      this.pending =
        (this.wx.getStorageSync(this.outboxKey()) as PendingCommand) || null;
      this.accept(data);
    } catch (error) {
      this.error = (error as Error).message;
      throw error;
    } finally {
      this.busy = false;
      this.changed();
    }
    if (this.pending) return this.retry();
  }

  async refresh(): Promise<any> {
    if (!this.session || this.busy) return;
    if (this.pending) return this.retry();
    this.busy = true;
    this.changed();
    try {
      this.accept(await this.request('/save'));
    } catch (error) {
      this.mode = 'offline';
      this.error = (error as Error).message;
      throw error;
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  async reconnect(): Promise<any> {
    // Reauthenticate expired sessions without deleting an unresolved outbox.
    if (this.busy) return;
    if (!this.session) return this.login();
    this.busy = true;
    this.changed();
    try {
      const code = await new Promise<string>((resolve, reject) =>
        this.wx.login({
          success: (r) =>
            r.code ? resolve(r.code) : reject(new Error('微信登录失败')),
          fail: () => reject(new Error('微信登录失败')),
        }),
      );
      const data = await this.request('/auth/wechat', 'POST', { code });
      if (data.user.id !== this.session.user.id)
        throw new Error('微信账号已变化，请先处理原账号未确认操作');
      this.session = {
        token: data.token,
        expiresAt: data.expiresAt,
        user: data.user,
      };
      this.wx.setStorageSync(SESSION, this.session);
      this.accept(data);
    } finally {
      this.busy = false;
      this.changed();
    }
    if (this.pending) return this.retry();
  }

  clearPending(): void {
    this.wx.removeStorageSync(this.outboxKey());
    this.pending = null;
  }

  async retry(): Promise<CloudSnapshot | undefined> {
    if (!this.session || !this.pending || this.busy) return;
    this.busy = true;
    this.changed();
    try {
      const data = (await this.request(
        '/commands',
        'POST',
        this.pending,
      )) as CloudSnapshot;
      this.accept(data);
      this.clearPending();
      return data;
    } catch (err) {
      const error = err as RequestError;
      this.error = error.message;
      if (
        error.status &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 401 &&
        error.status !== 429
      ) {
        this.clearPending();
        if (error.code === 'REVISION_CONFLICT')
          this.accept(await this.request('/save'));
      } else this.mode = 'offline';
      throw error;
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  async command(
    type: string,
    payload: Record<string, unknown> = {},
  ): Promise<
    | { state: GameState; effects?: { bread?: number; coins?: number } }
    | undefined
  > {
    if (this.busy) throw new Error('正在保存，请稍候');
    if (this.pending) throw new Error('请先重试同步，确认上一次操作');
    if (!this.cloud) {
      const state = copy(this.local);
      daily(state, Date.now());
      const effects = reduce(state, type, payload, Date.now(), makeId);
      this.wx.setStorageSync(LOCAL, state);
      this.local = state;
      this.changed();
      return { state, effects };
    }
    if (this.mode !== 'cloud' || !this.snapshot)
      throw new Error('请先恢复云存档连接');
    this.pending = {
      requestId: makeId(),
      expectedRevision: this.snapshot.revision,
      type,
      payload,
    };
    // Persist before sending. A lost response must retry the same request ID.
    try {
      this.wx.setStorageSync(this.outboxKey(), this.pending);
    } catch {
      this.pending = null;
      throw new Error('无法保存待确认操作，请检查存储空间');
    }
    return this.retry();
  }

  async logout(): Promise<void> {
    if (this.busy || this.pending)
      throw new Error('请先确认当前同步结果，再退出');
    if (this.session) await this.request('/auth/logout', 'POST', {});
    this.wx.removeStorageSync(SESSION);
    this.session = null;
    this.snapshot = null;
    this.mode = 'local';
    this.error = '';
    this.changed();
  }
}

export { RULES, CATALOG };
