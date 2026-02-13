const test = require('node:test');
const assert = require('node:assert/strict');
const ApprovalStore = require('../services/approvalStore');

test('consumes valid token once', () => {
  const store = new ApprovalStore({ defaultTtlMs: 2000 });
  const approval = store.createApproval({
    action: 'save_sections',
    vaultId: 'ownedge_v3',
  });

  const first = store.consumeApproval({
    token: approval.token,
    action: 'save_sections',
    vaultId: 'ownedge_v3',
  });
  const second = store.consumeApproval({
    token: approval.token,
    action: 'save_sections',
    vaultId: 'ownedge_v3',
  });

  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'token_already_used');
});

test('rejects token with wrong action scope', () => {
  const store = new ApprovalStore({ defaultTtlMs: 2000 });
  const approval = store.createApproval({
    action: 'generate_ai_plan',
    vaultId: 'ownedge_v3',
  });

  const result = store.consumeApproval({
    token: approval.token,
    action: 'save_sections',
    vaultId: 'ownedge_v3',
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'scope_mismatch');
});

test('expires tokens based on ttl', async () => {
  const store = new ApprovalStore({ defaultTtlMs: 20 });
  const approval = store.createApproval({
    action: 'run_progress_scan',
    vaultId: 'ownedge_v3',
  });

  await new Promise((resolve) => setTimeout(resolve, 30));

  const result = store.consumeApproval({
    token: approval.token,
    action: 'run_progress_scan',
    vaultId: 'ownedge_v3',
  });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'token_expired');
});
