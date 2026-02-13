const path = require('path');
const os = require('os');
const fs = require('fs');
const { parseStatusYaml, getWorkspaces } = require('../parsers/yamlParser');

function expandTilde(p) {
  if (typeof p !== 'string') return p;
  if (!p.startsWith('~/')) return p;
  return path.join(os.homedir(), p.slice(2));
}

function getWorkspaceByVaultId(knowledgePath, vaultId) {
  const statusData = parseStatusYaml(knowledgePath);
  const workspaces = getWorkspaces(statusData);

  const ws = workspaces.find((w) => (w.name || '').toLowerCase() === vaultId);
  if (!ws) return null;

  const resolvedPath = expandTilde(ws.path || '');
  return {
    name: ws.name,
    vaultId,
    path: resolvedPath,
    exists: resolvedPath ? fs.existsSync(resolvedPath) : false,
    ecosystem: ws.ecosystem,
    contractVersion: ws.contract_version,
  };
}

function getWorkspaceAllowlist(env = process.env) {
  const raw = typeof env.WORKSPACE_ROOT_ALLOWLIST === 'string'
    ? env.WORKSPACE_ROOT_ALLOWLIST
    : '';

  const parsed = raw
    .split(',')
    .map((item) => expandTilde(item.trim()))
    .filter(Boolean)
    .map((item) => path.resolve(item));

  if (parsed.length > 0) return parsed;
  return [path.resolve(os.homedir())];
}

function isPathAllowed(targetPath, allowlist) {
  if (!targetPath) return false;
  const resolvedTarget = path.resolve(targetPath);

  return allowlist.some((root) => {
    const resolvedRoot = path.resolve(root);
    if (resolvedTarget === resolvedRoot) return true;
    const rel = path.relative(resolvedRoot, resolvedTarget);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  });
}

function validateWorkspaceAccess(workspace, env = process.env) {
  if (!workspace) {
    return { ok: false, status: 404, error: 'Workspace not found in status.yaml' };
  }

  if (!workspace.exists) {
    return { ok: false, status: 404, error: 'Workspace path does not exist on disk', details: workspace };
  }

  const allowlist = getWorkspaceAllowlist(env);
  if (!isPathAllowed(workspace.path, allowlist)) {
    return {
      ok: false,
      status: 403,
      error: 'Workspace path is outside allowlisted roots',
      details: { path: workspace.path, allowlist },
    };
  }

  return { ok: true, allowlist };
}

module.exports = {
  getWorkspaceByVaultId,
  expandTilde,
  getWorkspaceAllowlist,
  isPathAllowed,
  validateWorkspaceAccess,
};
