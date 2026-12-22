"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CATALOG = exports.RULES = exports.GameStore = void 0;
const { initial, daily, reduce, RULES } = require('../shared/rules.js');
exports.RULES = RULES;
const CATALOG = require('../server/catalog.json');
exports.CATALOG = CATALOG;
const LOCAL = 'lp-wx-local-v1';
const SESSION = 'lp-wx-session-v1';
const copy = (data) => JSON.parse(JSON.stringify(data));
const makeId = () => 'wx_' +
    Date.now().toString(36) +
    '_' +
    Math.random().toString(36).slice(2) +
    Math.random().toString(36).slice(2);
class GameStore {
    constructor(wxApi, config) {
        this.wx = wxApi;
        this.config = config;
        this.listeners = [];
        this.busy = false;
        this.pending = null;
        this.session = wxApi.getStorageSync(SESSION) || null;
        const local = wxApi.getStorageSync(LOCAL);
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
            ? wxApi.getStorageSync('lp-wx-cache:' + this.session.user.id) || null
            : null;
        this.pending = this.session
            ? wxApi.getStorageSync(this.outboxKey()) || null
            : null;
        this.error = '';
        this.clock = Date.now();
    }
    get state() {
        return this.snapshot?.state || this.local;
    }
    get cloud() {
        return !!this.session;
    }
    now() {
        return this.cloud && this.snapshot
            ? this.snapshot.serverTime + Math.max(0, Date.now() - this.clock)
            : Date.now();
    }
    status() {
        if (this.error)
            return this.error;
        if (this.busy)
            return '正在同步…';
        if (this.pending)
            return '操作结果待确认，请重试同步';
        if (this.mode === 'offline')
            return '云存档未连接，操作已暂停';
        return this.cloud ? '微信云存档已连接' : '本地试玩 · 未连接云端';
    }
    subscribe(callback) {
        this.listeners.push(callback);
    }
    changed() {
        for (const fn of this.listeners)
            fn();
    }
    outboxKey() {
        return 'lp-wx-outbox:' + this.session.user.id;
    }
    accept(data) {
        this.snapshot = data;
        this.clock = Date.now();
        this.mode = 'cloud';
        this.error = '';
        // Cache game state only; the token lives in the separate session record.
        const { state, revision, serverTime, updatedAt, rules } = data;
        this.wx.setStorageSync('lp-wx-cache:' + this.session.user.id, {
            state,
            revision,
            serverTime,
            updatedAt,
            rules,
        });
        this.changed();
    }
    request(path, method = 'GET', data) {
        const origin = this.config.apiOrigin.replace(/\/$/, '');
        const allowed = /^https:\/\/[^/?#]+$/.test(origin) ||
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
                    if (res.statusCode >= 200 && res.statusCode < 300)
                        resolve(res.data);
                    else {
                        const error = new Error(res.data?.error?.message || '请求未完成');
                        error.status = res.statusCode;
                        error.code = res.data?.error?.code;
                        reject(error);
                    }
                },
                fail: () => reject(new Error('网络未连接，操作结果可能尚未确认')),
            });
        });
    }
    async login() {
        if (this.busy)
            return;
        if (this.session)
            return this.refresh();
        this.busy = true;
        this.error = '';
        this.changed();
        try {
            const code = await new Promise((resolve, reject) => this.wx.login({
                success: (res) => res.code
                    ? resolve(res.code)
                    : reject(new Error('未获得微信登录凭证')),
                fail: () => reject(new Error('微信登录失败')),
            }));
            const data = await this.request('/auth/wechat', 'POST', { code });
            this.session = {
                token: data.token,
                expiresAt: data.expiresAt,
                user: data.user,
            };
            this.wx.setStorageSync(SESSION, this.session);
            this.pending =
                this.wx.getStorageSync(this.outboxKey()) || null;
            this.accept(data);
        }
        catch (error) {
            this.error = error.message;
            throw error;
        }
        finally {
            this.busy = false;
            this.changed();
        }
        if (this.pending)
            return this.retry();
    }
    async refresh() {
        if (!this.session || this.busy)
            return;
        if (this.pending)
            return this.retry();
        this.busy = true;
        this.changed();
        try {
            this.accept(await this.request('/save'));
        }
        catch (error) {
            this.mode = 'offline';
            this.error = error.message;
            throw error;
        }
        finally {
            this.busy = false;
            this.changed();
        }
    }
    async reconnect() {
        // Reauthenticate expired sessions without deleting an unresolved outbox.
        if (this.busy)
            return;
        if (!this.session)
            return this.login();
        this.busy = true;
        this.changed();
        try {
            const code = await new Promise((resolve, reject) => this.wx.login({
                success: (r) => r.code ? resolve(r.code) : reject(new Error('微信登录失败')),
                fail: () => reject(new Error('微信登录失败')),
            }));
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
        }
        finally {
            this.busy = false;
            this.changed();
        }
        if (this.pending)
            return this.retry();
    }
    clearPending() {
        this.wx.removeStorageSync(this.outboxKey());
        this.pending = null;
    }
    async retry() {
        if (!this.session || !this.pending || this.busy)
            return;
        this.busy = true;
        this.changed();
        try {
            const data = (await this.request('/commands', 'POST', this.pending));
            this.accept(data);
            this.clearPending();
            return data;
        }
        catch (err) {
            const error = err;
            this.error = error.message;
            if (error.status &&
                error.status >= 400 &&
                error.status < 500 &&
                error.status !== 401 &&
                error.status !== 429) {
                this.clearPending();
                if (error.code === 'REVISION_CONFLICT')
                    this.accept(await this.request('/save'));
            }
            else
                this.mode = 'offline';
            throw error;
        }
        finally {
            this.busy = false;
            this.changed();
        }
    }
    async command(type, payload = {}) {
        if (this.busy)
            throw new Error('正在保存，请稍候');
        if (this.pending)
            throw new Error('请先重试同步，确认上一次操作');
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
        }
        catch {
            this.pending = null;
            throw new Error('无法保存待确认操作，请检查存储空间');
        }
        return this.retry();
    }
    async logout() {
        if (this.busy || this.pending)
            throw new Error('请先确认当前同步结果，再退出');
        if (this.session)
            await this.request('/auth/logout', 'POST', {});
        this.wx.removeStorageSync(SESSION);
        this.session = null;
        this.snapshot = null;
        this.mode = 'local';
        this.error = '';
        this.changed();
    }
}
exports.GameStore = GameStore;
