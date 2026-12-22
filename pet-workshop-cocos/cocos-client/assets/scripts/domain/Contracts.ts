export type PlatformKind = 'web' | 'wechat' | 'native';
export type CareKind = 'jump' | 'sit' | 'feed' | 'bath' | 'drink' | 'play';
export type CommandType =
  | 'pet.interact'
  | 'pet.rename'
  | 'production.start'
  | 'production.collect'
  | 'production.stop'
  | 'order.deliver'
  | 'decor.apply'
  | 'shop.upgrade';

export interface DiaryEntry {
  id: string;
  title: string;
  text: string;
  emoji: string;
  date: number;
}

export interface GameState {
  version: number;
  name: string;
  coins: number;
  bread: number;
  ordersDone: number;
  love: number;
  mood: number;
  level: number;
  created: number;
  careCounts: Record<string, number>;
  workStart: number | null;
  workRate: number | null;
  day: string;
  feedCount: number;
  playCount: number;
  tasks: { feed: boolean; play: boolean; work: boolean };
  owned: string[];
  placed: string[];
  diary: DiaryEntry[];
}

export interface User {
  id: string;
  username: string;
}

export interface Snapshot {
  state: GameState;
  revision: number;
  serverTime: number;
  updatedAt: number;
  effects?: { coins?: number; bread?: number };
}

export interface AuthResponse extends Snapshot {
  user: User;
  token?: string;
  expiresAt?: number;
}

export interface PendingCommand {
  requestId: string;
  expectedRevision: number;
  type: CommandType;
  payload: Record<string, unknown>;
}

export interface Session {
  user: User;
  token?: string;
}

export interface StoragePort {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
  remove(key: string): void;
}

export interface PlatformPort {
  readonly kind: PlatformKind;
  readonly storage: StoragePort;
  request<T>(
    path: string,
    method?: 'GET' | 'POST',
    body?: unknown,
    token?: string,
  ): Promise<T>;
  loginCode?(): Promise<string>;
  now(): number;
  requestId(): string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = '',
  ) {
    super(message);
  }
}

export function isState(value: unknown): value is GameState {
  if (!value || typeof value !== 'object') return false;
  const s = value as GameState;
  return (
    s.version === 1 &&
    typeof s.name === 'string' &&
    ['coins', 'bread', 'ordersDone', 'level', 'love', 'mood'].every((key) =>
      Number.isFinite((s as unknown as Record<string, unknown>)[key]),
    ) &&
    Array.isArray(s.owned) &&
    Array.isArray(s.placed) &&
    Array.isArray(s.diary) &&
    s.owned.every((id) => typeof id === 'string') &&
    s.placed.every((id) => typeof id === 'string')
  );
}
