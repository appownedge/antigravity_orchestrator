const test = require('node:test');
const assert = require('node:assert/strict');
const { createAccessControl } = require('../services/accessControl');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('rejects missing token when auth is enabled', () => {
  const access = createAccessControl({ CONTROL_TOWER_READ_TOKEN: 'read-token' });
  const req = { headers: {} };
  const res = createMockRes();

  let called = false;
  access.authMiddleware(req, res, () => {
    called = true;
  });

  assert.equal(called, false);
  assert.equal(res.statusCode, 401);
});

test('blocks read token on write endpoint', () => {
  const access = createAccessControl({ CONTROL_TOWER_READ_TOKEN: 'read-token' });
  const req = { headers: { authorization: 'Bearer read-token' } };
  const res = createMockRes();

  access.authMiddleware(req, res, () => {});
  access.requirePermission('write')(req, res, () => {});

  assert.equal(res.statusCode, 403);
});

test('allows control token on write endpoint', () => {
  const access = createAccessControl({ CONTROL_TOWER_CONTROL_TOKEN: 'control-token' });
  const req = { headers: { authorization: 'Bearer control-token' } };
  const res = createMockRes();

  access.authMiddleware(req, res, () => {});

  let called = false;
  access.requirePermission('write')(req, res, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(res.statusCode, 200);
});

test('supports auth disable mode for local troubleshooting', () => {
  const access = createAccessControl({ CONTROL_TOWER_AUTH_DISABLED: 'true' });
  const req = { headers: {} };
  const res = createMockRes();

  let called = false;
  access.authMiddleware(req, res, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(req.auth.level, 'control');
});
