/**
 * Execution & Verification Engine
 *
 * Dispatches work to target workspaces by:
 * 1. Running shell commands (git, test, build, lint) in workspace directories
 * 2. Reading/writing files in workspace directories
 * 3. Verifying results after each agent phase
 * 4. Reporting status back to the orchestrator dashboard
 *
 * This is the "hands" of the orchestrator — it can reach into any workspace
 * and do real work, then verify it was done correctly.
 */

const fs = require('fs');
const path = require('path');
const { execSync, exec } = require('child_process');

// ─── Safe Command Execution ─────────────────────────────────────────

/**
 * Run a command in a specific workspace directory
 * Returns structured result with stdout, stderr, exit code
 */
function runInWorkspace(workspacePath, command, options = {}) {
  const timeoutMs = options.timeoutMs || 60000; // 1 minute default
  const startedAt = Date.now();

  try {
    const stdout = execSync(command, {
      cwd: workspacePath,
      encoding: 'utf8',
      timeout: timeoutMs,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...options.env },
    });

    return {
      success: true,
      command,
      workspacePath,
      stdout: stdout.trim(),
      stderr: '',
      exitCode: 0,
      durationMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      success: false,
      command,
      workspacePath,
      stdout: (error.stdout || '').trim(),
      stderr: (error.stderr || '').trim(),
      exitCode: error.status || 1,
      durationMs: Date.now() - startedAt,
      error: error.message,
    };
  }
}

/**
 * Run a command in a workspace asynchronously (non-blocking)
 */
function runInWorkspaceAsync(workspacePath, command, options = {}) {
  const timeoutMs = options.timeoutMs || 120000;

  return new Promise((resolve) => {
    const startedAt = Date.now();
    const child = exec(command, {
      cwd: workspacePath,
      encoding: 'utf8',
      timeout: timeoutMs,
      env: { ...process.env, ...options.env },
    }, (error, stdout, stderr) => {
      resolve({
        success: !error,
        command,
        workspacePath,
        stdout: (stdout || '').trim(),
        stderr: (stderr || '').trim(),
        exitCode: error ? (error.code || 1) : 0,
        durationMs: Date.now() - startedAt,
        error: error ? error.message : null,
      });
    });
  });
}

// ─── Verification Actions ────────────────────────────────────────────

/**
 * Run tests in a workspace and return structured results
 */
async function verifyTests(workspacePath, testCommand) {
  if (!testCommand) {
    return {
      type: 'test',
      status: 'skipped',
      reason: 'No test command configured for this workspace',
    };
  }

  const result = await runInWorkspaceAsync(workspacePath, testCommand, { timeoutMs: 120000 });

  return {
    type: 'test',
    status: result.success ? 'passed' : 'failed',
    command: testCommand,
    output: result.stdout,
    errors: result.stderr,
    exitCode: result.exitCode,
    durationMs: result.durationMs,
  };
}

/**
 * Run linting in a workspace
 */
async function verifyLint(workspacePath, lintCommand) {
  if (!lintCommand) {
    return {
      type: 'lint',
      status: 'skipped',
      reason: 'No lint command configured for this workspace',
    };
  }

  const result = await runInWorkspaceAsync(workspacePath, lintCommand, { timeoutMs: 60000 });

  return {
    type: 'lint',
    status: result.success ? 'clean' : 'issues_found',
    command: lintCommand,
    output: result.stdout,
    errors: result.stderr,
    exitCode: result.exitCode,
    durationMs: result.durationMs,
  };
}

/**
 * Run build in a workspace to verify it compiles
 */
async function verifyBuild(workspacePath, buildCommand) {
  if (!buildCommand) {
    return {
      type: 'build',
      status: 'skipped',
      reason: 'No build command configured for this workspace',
    };
  }

  const result = await runInWorkspaceAsync(workspacePath, buildCommand, { timeoutMs: 180000 });

  return {
    type: 'build',
    status: result.success ? 'success' : 'failed',
    command: buildCommand,
    output: result.stdout.slice(-2000), // Last 2000 chars (build output can be huge)
    errors: result.stderr.slice(-2000),
    exitCode: result.exitCode,
    durationMs: result.durationMs,
  };
}

/**
 * Check git status after changes
 */
function verifyGitStatus(workspacePath) {
  const statusResult = runInWorkspace(workspacePath, 'git status --porcelain');
  const diffResult = runInWorkspace(workspacePath, 'git diff --stat');
  const branch = runInWorkspace(workspacePath, 'git rev-parse --abbrev-ref HEAD');

  const changedFiles = statusResult.success
    ? statusResult.stdout.split('\n').filter(Boolean)
    : [];

  return {
    type: 'git_status',
    branch: branch.success ? branch.stdout : 'unknown',
    changedFiles,
    changeCount: changedFiles.length,
    diffSummary: diffResult.success ? diffResult.stdout : '',
    hasChanges: changedFiles.length > 0,
  };
}

/**
 * Read a specific file from a workspace (for verification)
 */
function readWorkspaceFile(workspacePath, relativePath) {
  const fullPath = path.resolve(workspacePath, relativePath);

  // Security: ensure the path is within the workspace
  if (!fullPath.startsWith(path.resolve(workspacePath))) {
    return { success: false, error: 'Path escape attempt blocked' };
  }

  try {
    const content = fs.readFileSync(fullPath, 'utf8');
    return {
      success: true,
      path: relativePath,
      content,
      size: Buffer.byteLength(content, 'utf8'),
    };
  } catch (error) {
    return {
      success: false,
      path: relativePath,
      error: error.message,
    };
  }
}

/**
 * Check if specific files exist in a workspace
 */
function verifyFilesExist(workspacePath, expectedFiles) {
  const results = expectedFiles.map((relativePath) => {
    const fullPath = path.resolve(workspacePath, relativePath);
    const exists = fs.existsSync(fullPath);
    let size = null;
    if (exists) {
      try {
        size = fs.statSync(fullPath).size;
      } catch {
        // ignore
      }
    }
    return { path: relativePath, exists, size };
  });

  const allExist = results.every(r => r.exists);

  return {
    type: 'file_check',
    status: allExist ? 'all_present' : 'missing_files',
    files: results,
    missingCount: results.filter(r => !r.exists).length,
  };
}

// ─── Full Verification Pipeline ──────────────────────────────────────

/**
 * Run a complete verification suite on a workspace after changes
 *
 * @param {string} workspacePath - Absolute path to the workspace
 * @param {Object} commands - Available commands { test, build, lint }
 * @param {Object} options - Verification options
 * @param {string[]} options.expectedFiles - Files that should exist after the task
 * @param {boolean} options.runTests - Whether to run tests (default: true)
 * @param {boolean} options.runLint - Whether to run linting (default: true)
 * @param {boolean} options.runBuild - Whether to run build (default: false — can be slow)
 * @returns {Object} Full verification report
 */
async function runVerificationSuite(workspacePath, commands, options = {}) {
  const startedAt = Date.now();
  const results = {};

  // Always check git status
  results.git = verifyGitStatus(workspacePath);

  // Check expected files
  if (options.expectedFiles && options.expectedFiles.length > 0) {
    results.files = verifyFilesExist(workspacePath, options.expectedFiles);
  }

  // Run verification commands in parallel where possible
  const promises = [];

  if (options.runTests !== false && commands.test) {
    promises.push(
      verifyTests(workspacePath, commands.test).then(r => { results.tests = r; })
    );
  }

  if (options.runLint !== false && commands.lint) {
    promises.push(
      verifyLint(workspacePath, commands.lint).then(r => { results.lint = r; })
    );
  }

  if (options.runBuild === true && commands.build) {
    promises.push(
      verifyBuild(workspacePath, commands.build).then(r => { results.build = r; })
    );
  }

  await Promise.all(promises);

  // Calculate overall verdict
  const verdict = calculateVerdict(results);

  return {
    workspacePath,
    verifiedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    verdict,
    results,
  };
}

/**
 * Calculate an overall pass/fail verdict from verification results
 */
function calculateVerdict(results) {
  const issues = [];

  if (results.tests?.status === 'failed') {
    issues.push({ severity: 'critical', source: 'tests', message: 'Tests failed' });
  }

  if (results.lint?.status === 'issues_found') {
    issues.push({ severity: 'medium', source: 'lint', message: 'Lint issues found' });
  }

  if (results.build?.status === 'failed') {
    issues.push({ severity: 'critical', source: 'build', message: 'Build failed' });
  }

  if (results.files?.status === 'missing_files') {
    issues.push({
      severity: 'high',
      source: 'files',
      message: `${results.files.missingCount} expected file(s) missing`,
    });
  }

  if (!results.git?.hasChanges) {
    issues.push({ severity: 'warning', source: 'git', message: 'No file changes detected — was work actually done?' });
  }

  const hasCritical = issues.some(i => i.severity === 'critical');
  const hasHigh = issues.some(i => i.severity === 'high');

  let status;
  if (hasCritical) {
    status = 'failed';
  } else if (hasHigh) {
    status = 'issues';
  } else if (issues.length > 0) {
    status = 'warnings';
  } else {
    status = 'passed';
  }

  return { status, issues };
}

// ─── Mission Execution Tracker ───────────────────────────────────────

/**
 * Track the execution of a multi-agent mission
 */
class MissionTracker {
  constructor(missionBrief) {
    this.missionId = missionBrief.missionId;
    this.title = missionBrief.title;
    this.targetWorkspace = missionBrief.targetWorkspace;
    this.workspacePath = missionBrief.workspacePath;
    this.agents = missionBrief.agents.map(a => ({
      ...a,
      status: 'pending',
      startedAt: null,
      completedAt: null,
      result: null,
    }));
    this.executionMode = missionBrief.executionMode;
    this.status = 'pending';
    this.startedAt = null;
    this.completedAt = null;
    this.verification = null;
    this.log = [];
  }

  addLog(message, level = 'info') {
    this.log.push({
      timestamp: new Date().toISOString(),
      level,
      message,
    });
  }

  startMission() {
    this.status = 'in_progress';
    this.startedAt = new Date().toISOString();
    this.addLog(`Mission started: ${this.title}`);
  }

  startAgent(agentId) {
    const agent = this.agents.find(a => a.id === agentId);
    if (agent) {
      agent.status = 'in_progress';
      agent.startedAt = new Date().toISOString();
      this.addLog(`Agent ${agentId} started`);
    }
  }

  completeAgent(agentId, result) {
    const agent = this.agents.find(a => a.id === agentId);
    if (agent) {
      agent.status = result.success ? 'completed' : 'failed';
      agent.completedAt = new Date().toISOString();
      agent.result = result;
      this.addLog(
        `Agent ${agentId} ${agent.status}: ${result.summary || ''}`,
        result.success ? 'info' : 'error'
      );
    }
  }

  setVerification(verificationResult) {
    this.verification = verificationResult;
    this.addLog(
      `Verification complete: ${verificationResult.verdict.status}`,
      verificationResult.verdict.status === 'passed' ? 'info' : 'warning'
    );
  }

  completeMission(success) {
    this.status = success ? 'completed' : 'failed';
    this.completedAt = new Date().toISOString();
    this.addLog(`Mission ${this.status}: ${this.title}`, success ? 'info' : 'error');
  }

  getSummary() {
    return {
      missionId: this.missionId,
      title: this.title,
      targetWorkspace: this.targetWorkspace,
      status: this.status,
      startedAt: this.startedAt,
      completedAt: this.completedAt,
      agents: this.agents.map(a => ({
        id: a.id,
        status: a.status,
        startedAt: a.startedAt,
        completedAt: a.completedAt,
        success: a.result?.success,
      })),
      verification: this.verification ? {
        verdict: this.verification.verdict,
        durationMs: this.verification.durationMs,
      } : null,
      log: this.log,
    };
  }
}

// In-memory store for active missions
const activeMissions = new Map();

function createMission(missionBrief) {
  const tracker = new MissionTracker(missionBrief);
  activeMissions.set(tracker.missionId, tracker);
  return tracker;
}

function getMission(missionId) {
  return activeMissions.get(missionId);
}

function listMissions() {
  return Array.from(activeMissions.values()).map(m => m.getSummary());
}

module.exports = {
  runInWorkspace,
  runInWorkspaceAsync,
  verifyTests,
  verifyLint,
  verifyBuild,
  verifyGitStatus,
  verifyFilesExist,
  readWorkspaceFile,
  runVerificationSuite,
  calculateVerdict,
  MissionTracker,
  createMission,
  getMission,
  listMissions,
};
