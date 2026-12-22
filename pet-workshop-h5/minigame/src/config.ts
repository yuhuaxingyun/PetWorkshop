import type { MiniGameConfig } from './types';

const config: MiniGameConfig = {
  // Empty = local demo. Set your HTTPS API origin before cloud/device testing.
  // Never use 127.0.0.1 on a physical phone to reach your computer.
  apiOrigin: '',
  allowLocalHttp: false,
};

export = config;
