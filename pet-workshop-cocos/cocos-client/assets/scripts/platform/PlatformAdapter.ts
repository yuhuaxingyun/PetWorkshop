import { sys } from 'cc';
import {
  ApiError,
  PlatformKind,
  PlatformPort,
  StoragePort,
} from '../domain/Contracts';

interface WxRuntime {
  request(options: {
    url: string;
    method: string;
    data?: unknown;
    timeout: number;
    header: Record<string, string>;
    success(result: { statusCode: number; data: unknown }): void;
    fail(): void;
  }): void;
  login(options: {
    success(result: { code?: string }): void;
    fail(): void;
  }): void;
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: unknown): void;
  removeStorageSync(key: string): void;
  getWindowInfo?(): {
    windowHeight: number;
    safeArea?: { top: number; bottom: number };
  };
  getMenuButtonBoundingClientRect?(): { bottom: number };
}

declare const wx: WxRuntime | undefined;

export interface BackendConfig {
  apiOrigin: string;
  allowLocalHttp: boolean;
}

export function createPlatform(config: BackendConfig): PlatformPort {
  const runtime = typeof wx !== 'undefined' ? wx : null;
  const kind: PlatformKind = runtime
    ? 'wechat'
    : sys.isNative
      ? 'native'
      : 'web';
  const page = typeof location === 'undefined' ? null : location;
  const preview =
    kind === 'web' &&
    !config.apiOrigin &&
    page?.protocol === 'http:' &&
    page.port === '7456' &&
    ['localhost', '127.0.0.1'].includes(page.hostname);
  const origin = preview
    ? 'http://' + page.hostname + ':8765'
    : config.apiOrigin.replace(/\/$/, '');
  const storage: StoragePort = {
    get(key) {
      const raw = runtime
        ? runtime.getStorageSync(key)
        : sys.localStorage.getItem(key);
      if (!raw) return null;
      if (typeof raw !== 'string') return raw;
      try {
        return JSON.parse(raw) as unknown;
      } catch {
        return null;
      }
    },
    set(key, value) {
      if (runtime) runtime.setStorageSync(key, value);
      else sys.localStorage.setItem(key, JSON.stringify(value));
    },
    remove(key) {
      if (runtime) runtime.removeStorageSync(key);
      else sys.localStorage.removeItem(key);
    },
  };
  const prefix =
    kind === 'wechat'
      ? '/api/minigame'
      : kind === 'native'
        ? '/api/native'
        : '/api';
  function validateOrigin(): void {
    if (preview || (!origin && kind === 'web')) return;
    if (/^https:\/\/[^/?#]+$/.test(origin)) return;
    if (
      config.allowLocalHttp &&
      /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)
    )
      return;
    throw new ApiError('请配置有效的 HTTPS 游戏服务地址');
  }
  function decode<T>(status: number, data: unknown): T {
    if (status >= 200 && status < 300) return data as T;
    const result = data as { error?: { message?: string; code?: string } };
    throw new ApiError(
      result?.error?.message || '服务请求未完成',
      status,
      result?.error?.code,
    );
  }
  return {
    kind,
    storage,
    now: () => Date.now(),
    requestId: () =>
      'cc_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2) +
      Math.random().toString(36).slice(2),
    async request<T>(
      path: string,
      method: 'GET' | 'POST' = 'GET',
      body?: unknown,
      token?: string,
    ): Promise<T> {
      validateOrigin();
      const url = origin + prefix + path;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (kind !== 'web' && token) headers.Authorization = 'Bearer ' + token;
      if (runtime)
        return new Promise<T>((resolve, reject) =>
          runtime.request({
            url,
            method,
            data: body,
            timeout: 10000,
            header: headers,
            success(result) {
              try {
                resolve(decode<T>(result.statusCode, result.data));
              } catch (error) {
                reject(error);
              }
            },
            fail: () =>
              reject(
                new ApiError(
                  preview
                    ? '本地游戏服务未连接，请启动服务后重试'
                    : '网络中断，请确认待处理操作',
                ),
              ),
          }),
        );
      // Cocos supplies XMLHttpRequest on Web and native App runtimes.
      return new Promise<T>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(method, url, true);
        xhr.timeout = 10000;
        if (kind === 'web') xhr.withCredentials = true;
        for (const [key, value] of Object.entries(headers))
          xhr.setRequestHeader(key, value);
        xhr.onload = () => {
          try {
            let result: unknown;
            try {
              result = JSON.parse(xhr.responseText);
            } catch {
              throw new ApiError('游戏服务响应异常，请稍后重试');
            }
            resolve(decode<T>(xhr.status, result));
          } catch (error) {
            reject(error);
          }
        };
        xhr.onerror = xhr.ontimeout = () =>
          reject(
            new ApiError(
              preview
                ? '本地游戏服务未连接，请启动服务后重试'
                : '网络中断，请确认待处理操作',
            ),
          );
        xhr.send(body === undefined ? null : JSON.stringify(body));
      });
    },
    loginCode: runtime
      ? () =>
          new Promise<string>((resolve, reject) =>
            runtime.login({
              success: (result) =>
                result.code
                  ? resolve(result.code)
                  : reject(new Error('未取得微信登录凭证')),
              fail: () => reject(new Error('微信登录失败')),
            }),
          )
      : undefined,
  };
}

export function wechatTopInset(screenHeight: number): number {
  const runtime = typeof wx !== 'undefined' ? wx : null;
  if (!runtime) return 0;
  const info = runtime.getWindowInfo?.();
  const bottom = runtime.getMenuButtonBoundingClientRect?.().bottom || 0;
  return (
    (Math.max(info?.safeArea?.top || 0, bottom) * screenHeight) /
    (info?.windowHeight || screenHeight)
  );
}
