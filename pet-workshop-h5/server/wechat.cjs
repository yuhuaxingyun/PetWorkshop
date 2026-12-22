'use strict';
const { AppError } = require('./service.cjs');

// AppSecret and session_key stay on the server. Never log the exchange URL.
function createWechatExchange({ appId, secret, fetcher = fetch } = {}) {
  if (!appId || !secret) return null;
  return async (code) => {
    const query = new URLSearchParams({
      appid: appId,
      secret,
      js_code: code,
      grant_type: 'authorization_code',
    });
    try {
      const response = await fetcher(
        'https://api.weixin.qq.com/sns/jscode2session?' + query,
        { signal: AbortSignal.timeout(8000), redirect: 'error' },
      );
      if (!response.ok) throw Error('exchange unavailable');
      const data = await response.json();
      if (data.errcode || typeof data.openid !== 'string' || !data.openid)
        throw new AppError(
          401,
          'WECHAT_LOGIN_FAILED',
          '微信登录凭证已失效，请重试',
        );
      return { appId, openId: data.openid };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        503,
        'WECHAT_UNAVAILABLE',
        '微信登录服务暂不可用，请重试',
      );
    }
  };
}
module.exports = { createWechatExchange };
