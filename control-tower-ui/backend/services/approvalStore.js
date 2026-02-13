const crypto = require('crypto');

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

class ApprovalStore {
  constructor(options = {}) {
    this.defaultTtlMs = options.defaultTtlMs || DEFAULT_TTL_MS;
    this.maxRecords = options.maxRecords || 2000;
    this.records = new Map();
  }

  createApproval({ action, vaultId, requestedBy, reason, ttlMs }) {
    if (!action || !vaultId) {
      throw new Error('action and vaultId are required');
    }

    const token = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    const requestedTtlMs = Number(ttlMs);
    const effectiveTtlMs = Number.isFinite(requestedTtlMs) && requestedTtlMs > 0
      ? requestedTtlMs
      : this.defaultTtlMs;
    const expiresAtMs = now + effectiveTtlMs;

    this.prune();
    this.records.set(token, {
      token,
      action,
      vaultId,
      requestedBy: requestedBy || 'unknown',
      reason: reason || '',
      createdAtMs: now,
      expiresAtMs,
      usedAtMs: null,
    });

    return {
      token,
      action,
      vaultId,
      expiresAt: new Date(expiresAtMs).toISOString(),
    };
  }

  consumeApproval({ token, action, vaultId }) {
    if (!token) {
      return { ok: false, reason: 'missing_token' };
    }

    const record = this.records.get(token);
    if (!record) {
      return { ok: false, reason: 'token_not_found' };
    }

    const now = Date.now();
    if (record.usedAtMs) {
      return { ok: false, reason: 'token_already_used' };
    }

    if (record.expiresAtMs < now) {
      this.records.delete(token);
      return { ok: false, reason: 'token_expired' };
    }

    if (record.action !== action || record.vaultId !== vaultId) {
      return { ok: false, reason: 'scope_mismatch' };
    }

    record.usedAtMs = now;
    this.records.set(token, record);
    return { ok: true, approval: record };
  }

  prune(now = Date.now()) {
    if (this.records.size <= this.maxRecords) {
      for (const [token, record] of this.records.entries()) {
        if (record.expiresAtMs < now || record.usedAtMs) {
          this.records.delete(token);
        }
      }
      return;
    }

    const entries = [...this.records.entries()]
      .sort((a, b) => a[1].createdAtMs - b[1].createdAtMs);

    while (entries.length > this.maxRecords) {
      const oldest = entries.shift();
      if (!oldest) break;
      this.records.delete(oldest[0]);
    }
  }
}

module.exports = ApprovalStore;
