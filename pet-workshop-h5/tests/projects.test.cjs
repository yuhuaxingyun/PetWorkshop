'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { GameService } = require('../server/service.cjs');
const { createApplication } = require('../server/app.cjs');

test('independent project cookies do not overwrite or authenticate each other', async () => {
  const service = new GameService();
  const origin = 'http://127.0.0.1:8767';
  const staticRoot = path.resolve(__dirname, '..');
  const classic = createApplication({
    service,
    origin,
    staticRoot,
    cookieName: 'lp_session_classic',
  });
  const other = createApplication({ service, origin, staticRoot });
  const request = (app, method, url, body, cookie = '') =>
    app({
      method,
      url,
      headers: { origin, 'content-type': 'application/json', cookie },
      body: body === undefined ? '' : JSON.stringify(body),
      ip: 'split-project-test',
    });
  try {
    const created = await request(classic, 'POST', '/api/auth/register', {
      username: 'classic_player',
      password: 'fixture-password-123',
    });
    assert.equal(created.status, 201);
    const classicCookie = created.headers['Set-Cookie'].split(';')[0];
    assert(classicCookie.startsWith('lp_session_classic='));
    assert.equal(
      (await request(classic, 'GET', '/api/session', undefined, classicCookie))
        .status,
      200,
    );
    assert.equal(
      (await request(other, 'GET', '/api/session', undefined, classicCookie))
        .status,
      401,
    );
    const login = await request(other, 'POST', '/api/auth/login', {
      username: 'classic_player',
      password: 'fixture-password-123',
    });
    const otherCookie = login.headers['Set-Cookie'].split(';')[0];
    assert(otherCookie.startsWith('lp_session='));
    assert.equal(
      (await request(classic, 'GET', '/api/session', undefined, otherCookie))
        .status,
      401,
    );
    assert.equal(
      (
        await request(
          classic,
          'GET',
          '/api/session',
          undefined,
          otherCookie + '; ' + classicCookie,
        )
      ).status,
      200,
    );
  } finally {
    service.close();
  }
});
