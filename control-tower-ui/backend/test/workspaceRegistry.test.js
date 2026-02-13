const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const { isPathAllowed, getWorkspaceAllowlist } = require('../workspace/workspaceRegistry');

test('uses home directory as default allowlist', () => {
  const allowlist = getWorkspaceAllowlist({});
  assert.equal(allowlist.length, 1);
  assert.equal(allowlist[0], path.resolve(os.homedir()));
});

test('matches subpaths inside allowlisted roots', () => {
  const allowlist = [path.resolve('/tmp/workspaces')];
  const allowedPath = path.resolve('/tmp/workspaces/project-a');
  const blockedPath = path.resolve('/tmp/other/project-a');

  assert.equal(isPathAllowed(allowedPath, allowlist), true);
  assert.equal(isPathAllowed(blockedPath, allowlist), false);
});
