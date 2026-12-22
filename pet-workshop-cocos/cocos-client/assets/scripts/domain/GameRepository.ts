import { daily, initial, reduce } from '../generated/Rules.js';
import {
  ApiError,
  AuthResponse,
  CommandType,
  GameState,
  isState,
  PendingCommand,
  PlatformPort,
  Session,
  Snapshot,
} from './Contracts';

const LOCAL = 'little-paw-cocos-local-v1';
const SESSION = 'little-paw-cocos-session-v1';
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class GameRepository {
  private local: GameState;
  private snapshot: Snapshot | null = null;
  private session: Session | null = null;
  private pending: PendingCommand | null = null;
  private connected = false;
  private clock = 0;
  private listeners = new Set<() => void>();
  busy = false;
  error = '';

  constructor(readonly platform: PlatformPort) {
    const storage = platform.storage;
    // Read legacy local progress without overwriting its original key.
    const saved =
      storage.get(LOCAL) ||
      storage.get(
        platform.kind === 'wechat' ? 'lp-wx-local-v1' : 'little-paw-days-v1',
      );
    const defaults = initial(platform.now()) as GameState;
    this.local = isState(saved)
      ? {
          ...defaults,
          ...clone(saved),
          tasks: { ...defaults.tasks, ...saved.tasks },
          careCounts: { ...defaults.careCounts, ...saved.careCounts },
        }
      : defaults;
    const session = (storage.get(SESSION) ||
      (platform.kind === 'wechat'
        ? storage.get('lp-wx-session-v1')
        : null)) as Session | null;
    if (session?.user?.id && (platform.kind === 'web' || session.token)) {
      this.session = session;
      const cached = (storage.get(this.cacheKey()) ||
        (platform.kind === 'wechat'
          ? storage.get('lp-wx-cache:' + session.user.id)
          : null)) as Snapshot | null;
      if (cached && isState(cached.state)) this.snapshot = cached;
      this.pending = this.readPending();
    }
    this.clock = platform.now();
  }

  get state(): GameState {
    return this.snapshot?.state || this.local;
  }
  get user() {
    return this.session?.user || null;
  }
  get cloud(): boolean {
    return !!this.session;
  }
  get waiting(): boolean {
    return !!this.pending;
  }
  get canChange(): boolean {
    return !this.busy && !this.pending && (!this.cloud || this.connected);
  }
  get status(): string {
    if (this.error) return this.error;
    if (this.busy) return '正在同步…';
    if (this.pending) return '有操作待确认，请重试同步';
    return this.cloud
      ? this.connected
        ? '云存档已连接'
        : '云端未连接 · 暂停资产操作'
      : '本地试玩 · 与云端独立';
  }
  now(): number {
    return this.cloud && this.snapshot
      ? this.snapshot.serverTime + Math.max(0, this.platform.now() - this.clock)
      : this.platform.now();
  }
  subscribe(callback: () => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }
  private changed(): void {
    for (const callback of this.listeners) callback();
  }
  private cacheKey(): string {
    return 'little-paw-cocos-cache:' + this.session?.user.id;
  }
  private outboxKey(): string {
    return 'little-paw-cocos-outbox:' + this.session?.user.id;
  }
  private readPending(): PendingCommand | null {
    const storage = this.platform.storage;
    const current = storage.get(this.outboxKey());
    const legacy =
      this.platform.kind === 'wechat'
        ? 'lp-wx-outbox:'
        : 'little-paw-cloud-outbox:';
    const value = (current ||
      storage.get(legacy + this.session?.user.id)) as PendingCommand | null;
    if (
      !value ||
      typeof value.requestId !== 'string' ||
      !Number.isInteger(value.expectedRevision) ||
      typeof value.type !== 'string'
    )
      return null;
    if (!current) storage.set(this.outboxKey(), value);
    return value;
  }
  private request<T>(
    path: string,
    method: 'GET' | 'POST' = 'GET',
    body?: unknown,
  ): Promise<T> {
    return this.platform.request<T>(path, method, body, this.session?.token);
  }
  private accept(data: Snapshot): void {
    if (!isState(data.state) || !Number.isSafeInteger(data.revision))
      throw new Error('云存档格式不完整');
    if (this.snapshot && data.revision < this.snapshot.revision)
      throw new Error('拒绝覆盖旧版本云存档');
    this.snapshot = {
      state: data.state,
      revision: data.revision,
      serverTime: data.serverTime,
      updatedAt: data.updatedAt,
    };
    this.clock = this.platform.now();
    this.connected = true;
    this.error = '';
    // Cache is optional. Failure cannot turn a confirmed command into a failed purchase.
    try {
      this.platform.storage.set(this.cacheKey(), this.snapshot);
    } catch {
      /* Server remains authoritative. */
    }
    this.changed();
  }
  private useAuth(data: AuthResponse): void {
    if (this.pending && this.session?.user.id !== data.user.id)
      throw new Error('请先确认原账号的待处理操作');
    const sameUser = this.session?.user.id === data.user.id;
    this.session = {
      user: data.user,
      ...(data.token ? { token: data.token } : {}),
    };
    this.platform.storage.set(SESSION, this.session);
    if (!sameUser) this.snapshot = null;
    this.pending = this.readPending();
    this.accept(data);
  }
  async connect(username = '', password = '', register = false): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.changed();
    try {
      let data: AuthResponse;
      if (this.platform.kind === 'wechat') {
        const code = await this.platform.loginCode!();
        data = await this.request<AuthResponse>('/auth/wechat', 'POST', {
          code,
        });
      } else {
        if (
          this.pending &&
          username.toLowerCase() !== this.session?.user.username
        )
          throw new Error('请使用原账号恢复待确认操作');
        data = await this.request<AuthResponse>(
          register ? '/auth/register' : '/auth/login',
          'POST',
          { username, password },
        );
      }
      this.useAuth(data);
    } catch (error) {
      this.error = (error as Error).message;
      throw error;
    } finally {
      this.busy = false;
      this.changed();
    }
    if (this.pending) await this.retry();
  }
  async resume(): Promise<void> {
    if (this.busy) return;
    if (this.pending) return this.retry().then(() => {});
    this.busy = true;
    this.changed();
    try {
      const data = await this.request<AuthResponse>('/session');
      if (!this.session)
        this.useAuth(data); // Reuses the existing H5 HttpOnly cookie.
      else {
        if (data.user.id !== this.session.user.id)
          throw new Error('账号已变化，请先退出原账号');
        this.accept(data);
      }
    } catch (error) {
      this.connected = false;
      const apiError = error as ApiError;
      if (this.session || apiError.status !== 401)
        this.error = apiError.message;
      if (this.session) throw error;
    } finally {
      this.busy = false;
      this.changed();
    }
    if (this.pending) await this.retry();
  }
  async retry(): Promise<Snapshot | undefined> {
    if (!this.pending || !this.session || this.busy) return;
    this.busy = true;
    this.changed();
    try {
      const result = await this.request<Snapshot>(
        '/commands',
        'POST',
        this.pending,
      );
      this.accept(result);
      // If removal fails, retain the ID and replay safely next time.
      const requestId = this.pending.requestId;
      this.platform.storage.remove(this.outboxKey());
      const legacyKey =
        (this.platform.kind === 'wechat'
          ? 'lp-wx-outbox:'
          : 'little-paw-cloud-outbox:') + this.session.user.id;
      const legacy = this.platform.storage.get(
        legacyKey,
      ) as PendingCommand | null;
      if (legacy?.requestId === requestId)
        this.platform.storage.remove(legacyKey);
      this.pending = null;
      return result;
    } catch (error) {
      const apiError = error as ApiError;
      this.error = apiError.message;
      if (
        apiError.status >= 400 &&
        apiError.status < 500 &&
        ![401, 429].includes(apiError.status)
      ) {
        this.platform.storage.remove(this.outboxKey());
        this.pending = null;
        if (apiError.code === 'REVISION_CONFLICT')
          this.accept(await this.request<Snapshot>('/save'));
      } else this.connected = false;
      throw error;
    } finally {
      this.busy = false;
      this.changed();
    }
  }
  async command(
    type: CommandType,
    payload: Record<string, unknown> = {},
  ): Promise<Snapshot | undefined> {
    if (!this.canChange) throw new Error('请先连接云存档并确认上一次操作');
    if (!this.cloud) {
      const next = clone(this.local);
      daily(next, this.platform.now());
      const effects = reduce(next, type, payload, this.platform.now(), () =>
        this.platform.requestId(),
      );
      this.platform.storage.set(LOCAL, next);
      this.local = next;
      this.changed();
      return {
        state: next,
        effects,
        revision: 0,
        serverTime: this.platform.now(),
        updatedAt: this.platform.now(),
      };
    }
    this.pending = {
      type,
      payload,
      expectedRevision: this.snapshot!.revision,
      requestId: this.platform.requestId(),
    };
    try {
      this.platform.storage.set(this.outboxKey(), this.pending);
    } catch {
      this.pending = null;
      throw new Error('无法持久化操作，请检查存储空间');
    }
    return this.retry();
  }
  async logout(): Promise<void> {
    if (this.busy || this.pending) throw new Error('请先确认正在同步的操作');
    if (this.session) await this.request('/auth/logout', 'POST', {});
    this.platform.storage.remove(SESSION);
    this.session = null;
    this.snapshot = null;
    this.connected = false;
    this.error = '';
    this.changed();
  }
}
