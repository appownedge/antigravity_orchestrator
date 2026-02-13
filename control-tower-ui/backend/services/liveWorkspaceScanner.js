/**
 * Live Workspace Scanner
 *
 * Reaches into each tracked workspace on disk and reports real-time status:
 * - Git state (branch, uncommitted changes, last commit)
 * - Project type detection (Flutter, Node, React, etc.)
 * - Build/test readiness
 * - File structure summary
 * - Available skills and MCP config
 *
 * This replaces mock data with live truth from the filesystem.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const { parseStatusYaml, getWorkspaces } = require('../parsers/yamlParser');

function expandTilde(p) {
  if (!p || typeof p !== 'string') return p;
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return p;
}

/**
 * Run a shell command safely, returning stdout or null on failure
 */
function safeExec(cmd, cwd, timeoutMs = 10000) {
  try {
    return execSync(cmd, {
      cwd,
      encoding: 'utf8',
      timeout: timeoutMs,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Detect what kind of project lives in this workspace
 */
function detectProjectType(workspacePath) {
  const indicators = {
    flutter: ['pubspec.yaml'],
    node: ['package.json'],
    react: ['package.json'], // disambiguated below
    nextjs: ['next.config.js', 'next.config.mjs', 'next.config.ts'],
    python: ['requirements.txt', 'pyproject.toml', 'setup.py'],
    go: ['go.mod'],
    rust: ['Cargo.toml'],
  };

  const detected = [];

  for (const [type, files] of Object.entries(indicators)) {
    for (const file of files) {
      if (fs.existsSync(path.join(workspacePath, file))) {
        detected.push(type);
        break;
      }
    }
  }

  // Disambiguate react from plain node
  if (detected.includes('node') && !detected.includes('flutter')) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(workspacePath, 'package.json'), 'utf8'));
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (allDeps['react']) {
        detected.push('react');
      }
      if (allDeps['next']) {
        detected.push('nextjs');
      }
      if (allDeps['vue']) {
        detected.push('vue');
      }
      if (allDeps['express'] || allDeps['fastify'] || allDeps['koa']) {
        detected.push('backend-node');
      }
    } catch {
      // package.json unreadable
    }
  }

  // Deduplicate
  return [...new Set(detected)];
}

/**
 * Get git status for a workspace
 */
function getGitStatus(workspacePath) {
  if (!fs.existsSync(path.join(workspacePath, '.git'))) {
    return { initialized: false };
  }

  const branch = safeExec('git rev-parse --abbrev-ref HEAD', workspacePath);
  const lastCommitMsg = safeExec('git log -1 --pretty=%s', workspacePath);
  const lastCommitDate = safeExec('git log -1 --pretty=%ci', workspacePath);
  const lastCommitAuthor = safeExec('git log -1 --pretty=%an', workspacePath);
  const uncommittedRaw = safeExec('git status --porcelain', workspacePath);
  const uncommittedFiles = uncommittedRaw ? uncommittedRaw.split('\n').filter(Boolean) : [];
  const totalCommits = safeExec('git rev-list --count HEAD', workspacePath);
  const remoteUrl = safeExec('git remote get-url origin', workspacePath);

  // Changed files breakdown
  const modified = uncommittedFiles.filter(f => f.startsWith(' M') || f.startsWith('M ')).length;
  const added = uncommittedFiles.filter(f => f.startsWith('A ') || f.startsWith('??')).length;
  const deleted = uncommittedFiles.filter(f => f.startsWith(' D') || f.startsWith('D ')).length;

  return {
    initialized: true,
    branch,
    lastCommit: {
      message: lastCommitMsg,
      date: lastCommitDate,
      author: lastCommitAuthor,
    },
    totalCommits: totalCommits ? parseInt(totalCommits, 10) : 0,
    uncommittedChanges: {
      total: uncommittedFiles.length,
      modified,
      added,
      deleted,
      files: uncommittedFiles.slice(0, 20), // Cap at 20 for readability
    },
    hasUncommittedChanges: uncommittedFiles.length > 0,
    remoteUrl,
  };
}

/**
 * Detect available skills in a workspace (.claude/ config, skills/, etc.)
 */
function detectSkillsAndTools(workspacePath) {
  const skills = [];
  const mcpServers = [];

  // Check for .claude/settings.local.json
  const claudeSettingsPath = path.join(workspacePath, '.claude', 'settings.local.json');
  if (fs.existsSync(claudeSettingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(claudeSettingsPath, 'utf8'));
      if (settings.mcpServers) {
        for (const [name, config] of Object.entries(settings.mcpServers)) {
          mcpServers.push({ name, type: config.type || 'unknown', command: config.command });
        }
      }
      if (settings.permissions) {
        skills.push({ name: 'claude-permissions', details: settings.permissions });
      }
    } catch {
      // Unreadable
    }
  }

  // Check for skills/ directory
  const skillsDir = path.join(workspacePath, 'skills');
  if (fs.existsSync(skillsDir) && fs.statSync(skillsDir).isDirectory()) {
    try {
      const entries = fs.readdirSync(skillsDir);
      for (const entry of entries) {
        const skillPath = path.join(skillsDir, entry);
        if (fs.statSync(skillPath).isDirectory()) {
          const skillMd = path.join(skillPath, 'SKILL.md');
          if (fs.existsSync(skillMd)) {
            skills.push({ name: entry, hasDefinition: true, path: `skills/${entry}` });
          } else {
            skills.push({ name: entry, hasDefinition: false, path: `skills/${entry}` });
          }
        }
      }
    } catch {
      // Unreadable
    }
  }

  // Check for CLAUDE.md (project instructions)
  const claudeMd = path.join(workspacePath, 'CLAUDE.md');
  const hasClaude = fs.existsSync(claudeMd);

  return { skills, mcpServers, hasClaudeMd: hasClaude };
}

/**
 * Get a quick file structure summary (top-level + key files)
 */
function getStructureSummary(workspacePath) {
  const IGNORE = new Set([
    '.git', 'node_modules', 'dist', 'build', '.dart_tool',
    '.idea', '.vscode', 'Pods', 'DerivedData', '.gradle',
    '.next', '.turbo', '.cache', 'coverage', '.pub-cache',
    'android', 'ios', 'macos', 'linux', 'windows', 'web',
  ]);

  const topLevel = [];
  try {
    const entries = fs.readdirSync(workspacePath);
    for (const entry of entries) {
      if (IGNORE.has(entry)) continue;
      const full = path.join(workspacePath, entry);
      try {
        const stat = fs.statSync(full);
        topLevel.push({
          name: entry,
          isDirectory: stat.isDirectory(),
          size: stat.isDirectory() ? null : stat.size,
        });
      } catch {
        continue;
      }
    }
  } catch {
    return { topLevel: [], keyFiles: [] };
  }

  // Key files that reveal project intent
  const keyFileNames = [
    'pubspec.yaml', 'package.json', 'README.md', 'CLAUDE.md',
    '.env.example', 'firebase.json', 'Dockerfile', 'docker-compose.yml',
    'tsconfig.json', 'analysis_options.yaml', 'Makefile',
  ];

  const keyFiles = keyFileNames.filter(f => fs.existsSync(path.join(workspacePath, f)));

  return { topLevel, keyFiles };
}

/**
 * Detect available test/build commands
 */
function detectCommands(workspacePath, projectTypes) {
  const commands = {
    test: null,
    build: null,
    lint: null,
    dev: null,
  };

  if (projectTypes.includes('flutter')) {
    commands.test = 'flutter test';
    commands.build = 'flutter build';
    commands.lint = 'dart analyze';
    commands.dev = 'flutter run';
  }

  if (projectTypes.includes('node') || projectTypes.includes('react') || projectTypes.includes('nextjs')) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(workspacePath, 'package.json'), 'utf8'));
      const scripts = pkg.scripts || {};
      if (scripts.test) commands.test = 'npm test';
      if (scripts.build) commands.build = 'npm run build';
      if (scripts.lint) commands.lint = 'npm run lint';
      if (scripts.dev) commands.dev = 'npm run dev';
    } catch {
      // Fallback
    }
  }

  return commands;
}

/**
 * Scan a single workspace and return its full live status
 */
function scanWorkspaceLive(workspacePath) {
  const resolvedPath = expandTilde(workspacePath);

  if (!resolvedPath || !fs.existsSync(resolvedPath)) {
    return {
      path: resolvedPath,
      exists: false,
      error: 'Workspace path does not exist on disk',
      scannedAt: new Date().toISOString(),
    };
  }

  const projectTypes = detectProjectType(resolvedPath);
  const git = getGitStatus(resolvedPath);
  const tooling = detectSkillsAndTools(resolvedPath);
  const structure = getStructureSummary(resolvedPath);
  const commands = detectCommands(resolvedPath, projectTypes);

  return {
    path: resolvedPath,
    exists: true,
    projectTypes,
    git,
    tooling,
    structure,
    commands,
    scannedAt: new Date().toISOString(),
  };
}

/**
 * Scan ALL tracked workspaces from status.yaml
 */
function scanAllWorkspaces(knowledgePath) {
  const statusData = parseStatusYaml(knowledgePath);
  const workspaces = getWorkspaces(statusData);

  const results = {};

  for (const ws of workspaces) {
    const resolvedPath = expandTilde(ws.path);
    const scan = scanWorkspaceLive(resolvedPath);

    results[ws.name] = {
      ...scan,
      name: ws.name,
      ecosystem: ws.ecosystem || 'unknown',
      contractVersion: ws.contract_version || 'none',
      activeFeatures: ws.active_features || [],
      status: ws.status || 'unknown',
    };
  }

  return {
    scannedAt: new Date().toISOString(),
    workspaceCount: Object.keys(results).length,
    workspaces: results,
  };
}

module.exports = {
  scanWorkspaceLive,
  scanAllWorkspaces,
  detectProjectType,
  getGitStatus,
  detectSkillsAndTools,
  getStructureSummary,
  detectCommands,
};
