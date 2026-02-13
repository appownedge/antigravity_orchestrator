const fs = require('fs');
const path = require('path');

const DEFAULT_IGNORE_DIR_NAMES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.dart_tool',
  '.idea',
  '.vscode',
  'Pods',
  'DerivedData',
  '.gradle',
  '.next',
  '.turbo',
  '.cache',
  'coverage',
]);

function isSubpath(parent, child) {
  const rel = path.relative(parent, child);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function safeJoin(root, requestedRelativePath) {
  const full = path.resolve(root, requestedRelativePath);
  if (full === path.resolve(root)) return full;
  if (!isSubpath(root, full)) {
    throw new Error('Path escape blocked');
  }
  return full;
}

function shouldIgnoreDir(dirname) {
  return DEFAULT_IGNORE_DIR_NAMES.has(dirname);
}

function scanWorkspaceIndex(rootPath, options = {}) {
  const maxFiles = options.maxFiles ?? 4000;
  const maxDepth = options.maxDepth ?? 20;
  const maxFileBytes = options.maxFileBytes ?? 300_000;

  const startedAt = Date.now();
  const files = [];
  const importantFiles = [];
  const topFolders = new Map();

  if (!rootPath || !fs.existsSync(rootPath)) {
    return {
      rootPath,
      startedAt,
      finishedAt: Date.now(),
      totals: { files: 0, folders: 0, skipped: 0 },
      files,
      importantFiles,
      topFolders: [],
      warnings: ['Workspace path does not exist'],
    };
  }

  const stack = [{ absPath: rootPath, relPath: '', depth: 0 }];
  let folderCount = 0;
  let skipped = 0;

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) break;
    if (current.depth > maxDepth) {
      skipped += 1;
      continue;
    }

    let stat;
    try {
      stat = fs.statSync(current.absPath);
    } catch {
      skipped += 1;
      continue;
    }

    if (stat.isDirectory()) {
      folderCount += 1;
      const base = path.basename(current.absPath);
      if (current.relPath !== '' && shouldIgnoreDir(base)) {
        skipped += 1;
        continue;
      }

      let entries;
      try {
        entries = fs.readdirSync(current.absPath);
      } catch {
        skipped += 1;
        continue;
      }

      for (const entry of entries) {
        const abs = path.join(current.absPath, entry);
        const rel = current.relPath ? path.posix.join(current.relPath, entry) : entry;
        stack.push({ absPath: abs, relPath: rel, depth: current.depth + 1 });
      }
      continue;
    }

    if (!stat.isFile()) continue;
    if (files.length >= maxFiles) break;

    const rel = current.relPath;
    const size = stat.size;

    const top = rel.split('/')[0];
    topFolders.set(top, (topFolders.get(top) || 0) + 1);

    const record = {
      path: rel,
      size,
      mtimeMs: stat.mtimeMs,
      readable: size <= maxFileBytes,
    };
    files.push(record);

    // A few “index anchor” files help Claude label sections.
    const lower = rel.toLowerCase();
    if (
      lower.endsWith('pubspec.yaml') ||
      lower.endsWith('package.json') ||
      lower.endsWith('app.json') ||
      lower.endsWith('androidmanifest.xml') ||
      lower.endsWith('info.plist') ||
      lower.endsWith('main.dart') ||
      lower.endsWith('main.ts') ||
      lower.endsWith('main.tsx') ||
      lower.endsWith('app.tsx') ||
      lower.endsWith('readme.md')
    ) {
      importantFiles.push(record);
    }
  }

  const topFoldersSorted = [...topFolders.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([name, count]) => ({ name, count }));

  return {
    rootPath,
    startedAt,
    finishedAt: Date.now(),
    totals: { files: files.length, folders: folderCount, skipped },
    files,
    importantFiles,
    topFolders: topFoldersSorted,
    warnings: [],
  };
}

function listRecentFiles(rootPath, sectionPaths, sinceMs, options = {}) {
  const maxResults = options.maxResults ?? 25;
  const maxDepth = options.maxDepth ?? 25;

  if (!rootPath || !fs.existsSync(rootPath)) return [];

  const prefixes = (sectionPaths || [])
    .filter(Boolean)
    .map((p) => p.replace(/^[./]+/, '').replace(/\\/g, '/').replace(/\/+$/, ''))
    .filter((p) => p.length > 0);

  const stack = [{ absPath: rootPath, relPath: '', depth: 0 }];
  const results = [];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) break;
    if (current.depth > maxDepth) continue;

    let stat;
    try {
      stat = fs.statSync(current.absPath);
    } catch {
      continue;
    }

    if (stat.isDirectory()) {
      const base = path.basename(current.absPath);
      if (current.relPath !== '' && shouldIgnoreDir(base)) continue;

      let entries;
      try {
        entries = fs.readdirSync(current.absPath);
      } catch {
        continue;
      }

      for (const entry of entries) {
        const abs = path.join(current.absPath, entry);
        const rel = current.relPath ? path.posix.join(current.relPath, entry) : entry;
        stack.push({ absPath: abs, relPath: rel, depth: current.depth + 1 });
      }
      continue;
    }

    if (!stat.isFile()) continue;
    if (stat.mtimeMs < sinceMs) continue;

    const rel = current.relPath;
    if (prefixes.length > 0) {
      const matches = prefixes.some((prefix) => rel === prefix || rel.startsWith(prefix + '/'));
      if (!matches) continue;
    }

    results.push({ path: rel, mtimeMs: stat.mtimeMs });
    if (results.length >= maxResults) break;
  }

  return results.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

module.exports = {
  scanWorkspaceIndex,
  safeJoin,
  listRecentFiles,
};

