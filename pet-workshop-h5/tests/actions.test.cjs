'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto');
const { GameService } = require('../server/service.cjs');
const c = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '../courtyard3d.js'), 'utf8'),
  c,
);
const { Brain, walkable, ACTION_DURATION } = c.CourtyardMath;
test('all requested actions reach their stations in both zones and resume work', () => {
  for (const zone of ['yard', 'inside'])
    for (const action of ['jump', 'sit', 'eat', 'bath', 'drink']) {
      const b = new Brain();
      b.setZone(zone);
      b.sync(true);
      for (let i = 0; i < 1200 && b.mode !== 'work'; i++) b.tick(0.033);
      assert.equal(b.mode, 'work');
      assert.equal(b.act(action), true);
      for (let i = 0; i < 1600 && b.mode !== action; i++) {
        b.tick(0.033);
        assert(walkable(b.x, b.z, zone), zone + ' route for ' + action);
      }
      assert.equal(b.mode, action, zone + ' ' + action);
      for (let i = 0; i < Math.floor(ACTION_DURATION[action] / 0.033) - 3; i++)
        b.tick(0.033);
      assert.equal(b.mode, action);
      for (let i = 0; i < 1800 && b.mode !== 'work'; i++) b.tick(0.033);
      assert.equal(b.mode, 'work', action + ' resumes work');
    }
  const b = new Brain();
  assert.equal(b.act('unknown'), false);
  assert.equal(b.mode, 'idle');
});
test('new care actions persist daily counts, never create coin tasks and migrate old saves', async () => {
  let now = Date.parse('2026-12-16T08:00:00Z');
  const service = new GameService({ now: () => now });
  try {
    const auth = await service.register(
      'care_fixture',
      'fixture-password-123',
      'care-fixture',
    );
    let snap = service.snapshot(auth.user.id);
    assert.equal(snap.revision, 0);
    const coins = snap.state.coins;
    for (const kind of ['jump', 'sit', 'bath', 'drink']) {
      const op = {
        requestId: randomUUID(),
        expectedRevision: snap.revision,
        type: 'pet.interact',
        payload: { kind },
      };
      snap = service.execute(auth.user.id, op);
      assert.equal(snap.state.careCounts[kind], 1);
      assert.equal(snap.state.coins, coins);
      const replay = service.execute(auth.user.id, op);
      assert.equal(replay.state.careCounts[kind], 1);
      assert.equal(replay.replayed, true);
    }
    assert.deepEqual(Object.keys(snap.state.tasks).sort(), [
      'feed',
      'play',
      'work',
    ]);
    assert.throws(
      () =>
        service.execute(auth.user.id, {
          requestId: randomUUID(),
          expectedRevision: snap.revision,
          type: 'pet.interact',
          payload: { kind: ['bath'] },
        }),
      (e) => e.code === 'INVALID_ACTION',
    );
    for (let i = 0; i < 6; i++)
      snap = service.execute(auth.user.id, {
        requestId: randomUUID(),
        expectedRevision: snap.revision,
        type: 'pet.interact',
        payload: { kind: 'jump' },
      });
    assert.equal(snap.state.careCounts.jump, 7);
    assert.equal(snap.state.coins, coins);
    const old = { ...snap.state };
    delete old.careCounts;
    service.db
      .prepare('UPDATE games SET state=? WHERE user_id=?')
      .run(JSON.stringify(old), auth.user.id);
    snap = service.snapshot(auth.user.id);
    assert.equal(snap.state.careCounts.jump, 0);
    now += 86400000;
    snap = service.snapshot(auth.user.id);
    assert.equal(snap.state.careCounts.bath, 0);
  } finally {
    service.close();
  }
});
