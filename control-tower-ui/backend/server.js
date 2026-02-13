require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const KnowledgeScanner = require('./services/knowledgeScanner');
const GraphBuilder = require('./services/graphBuilder');
const FileWatcher = require('./services/fileWatcher');
const FirestoreClient = require('./services/firestoreClient');
const HealthAggregator = require('./services/healthAggregator');
const ApprovalStore = require('./services/approvalStore');
const { createAccessControl } = require('./services/accessControl');
const { parseMarkdown } = require('./parsers/markdownParser');
const { getWorkspaceByVaultId, validateWorkspaceAccess } = require('./workspace/workspaceRegistry');
const { scanWorkspaceIndex, listRecentFiles } = require('./workspace/workspaceScan');
const { generateBuildPlan } = require('./services/aiOrchestrator');
const agentRegistry = require('./services/agentRegistry');
const KnowledgeSynchronizer = require('./services/knowledgeSynchronizer');
const { scanWorkspaceLive, scanAllWorkspaces } = require('./services/liveWorkspaceScanner');
const { generateMissionBrief, generateCondensedPrompt } = require('./services/rapsPromptEngine');
const executionEngine = require('./services/executionEngine');
const { runPipeline, getPipelineState, startPipelineWatcher } = require('./services/agentPipeline');

const DEFAULT_PORT = 3001;
const DEFAULT_CACHE_TTL_MS = 5000;
const DEFAULT_KNOWLEDGE_PATH = path.join(__dirname, '../../knowledge');

const APPROVAL_ACTIONS = Object.freeze({
  SAVE_SECTIONS: 'save_sections',
  RUN_PROGRESS_SCAN: 'run_progress_scan',
  GENERATE_AI_PLAN: 'generate_ai_plan',
  GENERATE_MISSION: 'generate_mission',
  EXECUTE_IN_WORKSPACE: 'execute_in_workspace',
  VERIFY_WORKSPACE: 'verify_workspace',
});

function readHeaderValue(value) {
  if (Array.isArray(value)) return (value[0] || '').trim();
  if (typeof value === 'string') return value.trim();
  return '';
}

function createApp(options = {}) {
  const knowledgePath = options.knowledgePath || DEFAULT_KNOWLEDGE_PATH;
  const sectionsPath = path.join(knowledgePath, 'sections');
  const cacheTtlMs = options.cacheTtlMs || DEFAULT_CACHE_TTL_MS;

  const knowledgeScanner = options.knowledgeScanner || new KnowledgeScanner(knowledgePath);
  const graphBuilder = options.graphBuilder || new GraphBuilder();
  const knowledgeSynchronizer = options.knowledgeSynchronizer || new KnowledgeSynchronizer(knowledgePath);
  const firestoreClient = options.firestoreClient || new FirestoreClient();
  const healthAggregator = options.healthAggregator || new HealthAggregator(firestoreClient, knowledgePath);
  const approvalStore = options.approvalStore || new ApprovalStore();
  const accessControl = options.accessControl || createAccessControl(process.env);

  firestoreClient.initialize();

  const app = express();
  app.use(cors());
  app.use(express.json());

  let cachedGraph = null;
  let lastScanTime = null;

  function ensureSectionsDir() {
    if (!fs.existsSync(sectionsPath)) {
      fs.mkdirSync(sectionsPath, { recursive: true });
    }
  }

  function sectionsFilePath(vaultId) {
    return path.join(sectionsPath, `${vaultId}.json`);
  }

  function sectionStateFilePath(vaultId) {
    return path.join(sectionsPath, `${vaultId}.state.json`);
  }

  function resolveWorkspace(vaultId, res) {
    const workspace = getWorkspaceByVaultId(knowledgePath, vaultId);
    const access = validateWorkspaceAccess(workspace, process.env);
    if (!access.ok) {
      res.status(access.status || 400).json({
        error: access.error || 'Workspace access denied',
        details: access.details,
      });
      return null;
    }
    return workspace;
  }

  function requireApproval(action) {
    return (req, res, next) => {
      const token = readHeaderValue(req.headers['x-control-tower-approval']);
      const vaultId = req.params.vaultId;
      const result = approvalStore.consumeApproval({ token, action, vaultId });

      if (!result.ok) {
        return res.status(403).json({
          error: 'Approval required',
          details: result.reason,
        });
      }

      return next();
    };
  }

  // Public health endpoint for uptime checks.
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', knowledgePath });
  });

  // All other API endpoints require auth.
  app.use('/api', accessControl.authMiddleware);
  const requireRead = accessControl.requirePermission('read');
  const requireWrite = accessControl.requirePermission('write');

  app.post('/api/approvals/request', requireWrite, (req, res) => {
    try {
      const { action, vaultId, reason, ttlMs } = req.body || {};
      const allowedActions = new Set(Object.values(APPROVAL_ACTIONS));

      if (!allowedActions.has(action)) {
        return res.status(400).json({
          error: 'Invalid approval action',
          details: { allowedActions: [...allowedActions] },
        });
      }

      const workspace = resolveWorkspace(vaultId, res);
      if (!workspace) return;

      const approval = approvalStore.createApproval({
        action,
        vaultId,
        reason,
        ttlMs,
        requestedBy: req.auth?.source || 'unknown',
      });

      res.json({ ok: true, approval });
    } catch (error) {
      console.error('Error creating approval:', error);
      res.status(500).json({ error: 'Failed to create approval', details: error.message });
    }
  });

  app.get('/api/graph', requireRead, async (req, res) => {
    try {
      if (cachedGraph && lastScanTime && Date.now() - lastScanTime < cacheTtlMs) {
        return res.json(cachedGraph);
      }

      const { workspaces, features, ideations } = await knowledgeScanner.scanKnowledgeVault();
      const graph = graphBuilder.buildGraph(workspaces, features, ideations);

      cachedGraph = graph;
      lastScanTime = Date.now();
      return res.json(graph);
    } catch (error) {
      console.error('Error building graph:', error);
      return res.status(500).json({ error: 'Failed to build graph', details: error.message });
    }
  });

  app.post('/api/knowledge/sync', requireWrite, async (req, res) => {
    try {
      const { vaultId, workspacePath, workspaceName, usePipeline } = req.body || {};

      console.log('[Sync] Received request:', { vaultId, workspacePath, workspaceName, usePipeline });

      if (usePipeline && vaultId) {
        console.log('[Sync] Pipeline mode activated for vaultId:', vaultId);
        // Run the 8-agent knowledge pipeline
        const resolvedPath = workspacePath || path.join(__dirname, '../..');
        const name = workspaceName || vaultId;
        console.log('[Sync] Running pipeline with path:', resolvedPath);

        try {
          const pipelineId = await runPipeline(resolvedPath, knowledgePath, vaultId, name);
          console.log('[Sync] Pipeline started successfully. ID:', pipelineId);
          invalidateGraphCache();
          return res.json({ ok: true, pipelineId, message: 'Pipeline started' });
        } catch (pipelineError) {
          console.error('[Sync] Pipeline failed to start:', pipelineError);
          return res.status(500).json({ error: 'Pipeline failed to start', details: pipelineError.message });
        }
      }

      // Fallback to legacy sync
      console.log('[Sync] Using legacy sync mode');
      const results = await knowledgeSynchronizer.syncAll();
      invalidateGraphCache();
      res.json({ ok: true, results });
    } catch (error) {
      console.error('Sync failed:', error);
      res.status(500).json({ error: 'Sync failed', details: error.message });
    }
  });

  // Pipeline progress polling endpoint
  app.get('/api/knowledge/sync/status/:pipelineId', requireRead, (req, res) => {
    try {
      const state = getPipelineState(req.params.pipelineId);
      if (!state) {
        return res.status(404).json({ error: 'Pipeline not found' });
      }
      return res.json(state);
    } catch (error) {
      console.error('Error fetching pipeline status:', error);
      return res.status(500).json({ error: 'Failed to fetch pipeline status', details: error.message });
    }
  });

  app.get('/api/node/:type/:id', requireRead, (req, res) => {
    try {
      const { type, id } = req.params;

      let subdir;
      switch (type) {
        case 'workspace':
          subdir = 'workspaces';
          break;
        case 'feature':
          subdir = 'features';
          break;
        case 'ideation':
          subdir = 'ideation';
          break;
        case 'contract':
          subdir = 'contracts/data';
          break;
        default:
          return res.status(400).json({ error: 'Invalid node type' });
      }

      const filePath = path.join(knowledgePath, subdir, `${id}.md`);
      const parsed = parseMarkdown(filePath);

      if (!parsed) return res.status(404).json({ error: 'Node not found' });
      return res.json(parsed);
    } catch (error) {
      console.error('Error fetching node:', error);
      return res.status(500).json({ error: 'Failed to fetch node', details: error.message });
    }
  });

  // Create a new node (Feature or Ideation)
  app.post('/api/node/create', requireWrite, (req, res) => {
    try {
      const { type, name, description, vaultId } = req.body;

      if (!type || !name) {
        return res.status(400).json({ error: 'Type and name are required' });
      }

      const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      let subdir;
      let template = '';

      if (type === 'feature') {
        subdir = 'features';
        template = `---
id: ${id}
type: feature
label: "${name}"
status: planned
lane: green
contractLevel: high
workspaces:
  - "${vaultId || 'unknown'}"
dependencies: []
---

# ${name}

${description || 'No description provided.'}
`;
      } else if (type === 'ideation') {
        subdir = 'ideation';
        template = `---
id: ${id}
type: ideation
label: "${name}"
status: new
lane: green
linkedFeature: null
blocked: false
---

# ${name}

${description || 'No description provided.'}
`;
      } else {
        return res.status(400).json({ error: 'Invalid node type. Must be "feature" or "ideation".' });
      }

      const filePath = path.join(knowledgePath, subdir, `${id}.md`);

      if (fs.existsSync(filePath)) {
        return res.status(409).json({ error: 'Node with this name already exists' });
      }

      fs.writeFileSync(filePath, template, 'utf8');

      // Invalidate cache so graph refreshes
      invalidateGraphCache();

      return res.json({ ok: true, id, filePath });
    } catch (error) {
      console.error('Error creating node:', error);
      return res.status(500).json({ error: 'Failed to create node', details: error.message });
    }
  });

  app.get('/api/workspace/:vaultId/index', requireRead, (req, res) => {
    try {
      const { vaultId } = req.params;
      const workspace = resolveWorkspace(vaultId, res);
      if (!workspace) return;

      const index = scanWorkspaceIndex(workspace.path);
      res.json({ workspace, index });
    } catch (error) {
      console.error('Error indexing workspace:', error);
      res.status(500).json({ error: 'Failed to index workspace', details: error.message });
    }
  });

  app.get('/api/workspace/:vaultId/sections', requireRead, (req, res) => {
    try {
      const { vaultId } = req.params;
      const workspace = resolveWorkspace(vaultId, res);
      if (!workspace) return;

      ensureSectionsDir();
      const filePath = sectionsFilePath(vaultId);
      if (!fs.existsSync(filePath)) {
        return res.json({
          workspaceVaultId: vaultId,
          updatedAt: null,
          sections: [],
        });
      }

      const raw = fs.readFileSync(filePath, 'utf8');
      const json = JSON.parse(raw);
      return res.json(json);
    } catch (error) {
      console.error('Error reading sections:', error);
      return res.status(500).json({ error: 'Failed to read sections', details: error.message });
    }
  });

  app.post(
    '/api/workspace/:vaultId/sections',
    requireWrite,
    requireApproval(APPROVAL_ACTIONS.SAVE_SECTIONS),
    (req, res) => {
      try {
        const { vaultId } = req.params;
        const workspace = resolveWorkspace(vaultId, res);
        if (!workspace) return;

        ensureSectionsDir();
        const body = req.body || {};
        const sections = Array.isArray(body.sections) ? body.sections : [];

        const payload = {
          workspaceVaultId: vaultId,
          updatedAt: new Date().toISOString(),
          sections,
        };

        fs.writeFileSync(sectionsFilePath(vaultId), JSON.stringify(payload, null, 2), 'utf8');
        return res.json({ ok: true, saved: payload });
      } catch (error) {
        console.error('Error saving sections:', error);
        return res.status(500).json({ error: 'Failed to save sections', details: error.message });
      }
    }
  );

  app.post(
    '/api/workspace/:vaultId/progress-scan',
    requireWrite,
    requireApproval(APPROVAL_ACTIONS.RUN_PROGRESS_SCAN),
    (req, res) => {
      try {
        const { vaultId } = req.params;
        const workspace = resolveWorkspace(vaultId, res);
        if (!workspace) return;

        ensureSectionsDir();

        const sectionsDocPath = sectionsFilePath(vaultId);
        const sectionsDoc = fs.existsSync(sectionsDocPath)
          ? JSON.parse(fs.readFileSync(sectionsDocPath, 'utf8'))
          : { workspaceVaultId: vaultId, updatedAt: null, sections: [] };

        const statePath = sectionStateFilePath(vaultId);
        const prevState = fs.existsSync(statePath)
          ? JSON.parse(fs.readFileSync(statePath, 'utf8'))
          : { lastScanAtMs: 0 };

        const nowMs = Date.now();
        const sinceMs = typeof prevState.lastScanAtMs === 'number' ? prevState.lastScanAtMs : 0;

        const sectionResults = (sectionsDoc.sections || []).map((section) => {
          const sectionPaths = Array.isArray(section.paths) ? section.paths : [];
          const recent = listRecentFiles(workspace.path, sectionPaths, sinceMs);

          return {
            sectionId: section.id,
            name: section.name,
            status: section.status,
            recentChanges: recent,
            changedSinceLastScan: recent.length > 0,
          };
        });

        const payload = {
          workspace,
          scannedAt: new Date().toISOString(),
          sinceMs,
          results: sectionResults,
        };

        fs.writeFileSync(statePath, JSON.stringify({ lastScanAtMs: nowMs }, null, 2), 'utf8');
        return res.json(payload);
      } catch (error) {
        console.error('Error scanning progress:', error);
        return res.status(500).json({ error: 'Failed to scan progress', details: error.message });
      }
    }
  );

  app.post(
    '/api/workspace/:vaultId/ai/generate-plan',
    requireWrite,
    requireApproval(APPROVAL_ACTIONS.GENERATE_AI_PLAN),
    async (req, res) => {
      try {
        const { vaultId } = req.params;
        const workspace = resolveWorkspace(vaultId, res);
        if (!workspace) return;

        const { section, allSections } = req.body || {};
        if (!section) return res.status(400).json({ error: 'section is required' });

        const plan = await generateBuildPlan(section, allSections || []);
        return res.json(plan);
      } catch (error) {
        console.error('AI generate-plan error:', error);
        return res.status(500).json({ error: 'AI generation failed', details: error.message });
      }
    }
  );

  app.get('/api/workspace/:vaultId/health', requireRead, async (req, res) => {
    try {
      const { vaultId } = req.params;
      const workspace = resolveWorkspace(vaultId, res);
      if (!workspace) return;

      const health = await healthAggregator.getWorkspaceHealth(vaultId);
      return res.json(health);
    } catch (error) {
      console.error('Error fetching workspace health:', error);
      return res.status(500).json({ error: 'Failed to fetch health', details: error.message });
    }
  });

  app.get('/api/agents', requireRead, (req, res) => {
    try {
      res.json(agentRegistry.listAgents());
    } catch (error) {
      res.status(500).json({ error: 'Failed to list agents' });
    }
  });

  app.post('/api/agents/:agentId/invoke', requireWrite, async (req, res) => {
    try {
      const { agentId } = req.params;
      const { context } = req.body || {};
      const agent = agentRegistry.getAgent(agentId);

      if (!agent) return res.status(404).json({ error: 'Agent not found' });

      const prompt = agentRegistry.buildAgentPrompt(agentId, context || {});

      res.json({
        ok: true,
        agent,
        generatedPrompt: prompt,
        instruction: agentId === 'research_scout' ? 'This agent recommends using Web Search for latest data.' : null
      });
    } catch (error) {
      console.error('Error invoking agent:', error);
      res.status(500).json({ error: 'Failed to invoke agent' });
    }
  });


  app.get('/api/health/all', requireRead, async (req, res) => {
    try {
      const health = await healthAggregator.getAllWorkspacesHealth();
      return res.json(health);
    } catch (error) {
      console.error('Error fetching all health:', error);
      return res.status(500).json({ error: 'Failed to fetch health', details: error.message });
    }
  });

  app.get('/api/alerts/recent', requireRead, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit, 10) || 50;
      const alerts = await firestoreClient.getRecentAlerts(limit);
      return res.json(alerts);
    } catch (error) {
      console.error('Error fetching alerts:', error);
      return res.status(500).json({ error: 'Failed to fetch alerts', details: error.message });
    }
  });

  // ─── Live Workspace Scanner Endpoints ──────────────────────────────

  // Scan ALL workspaces — real-time status from disk
  app.get('/api/workspaces/live-scan', requireRead, (req, res) => {
    try {
      const results = scanAllWorkspaces(knowledgePath);
      res.json(results);
    } catch (error) {
      console.error('Error scanning all workspaces:', error);
      res.status(500).json({ error: 'Failed to scan workspaces', details: error.message });
    }
  });

  // Scan a SINGLE workspace by vaultId
  app.get('/api/workspace/:vaultId/live-scan', requireRead, (req, res) => {
    try {
      const { vaultId } = req.params;
      const workspace = resolveWorkspace(vaultId, res);
      if (!workspace) return;

      const scan = scanWorkspaceLive(workspace.path);
      res.json({ workspace, scan });
    } catch (error) {
      console.error('Error scanning workspace:', error);
      res.status(500).json({ error: 'Failed to scan workspace', details: error.message });
    }
  });

  // ─── RAPS Mission Brief Endpoints ────────────────────────────────

  // Generate a full multi-agent mission brief for a task
  app.post('/api/missions/generate', requireWrite, (req, res) => {
    try {
      const { task } = req.body || {};
      if (!task || !task.title || !task.targetWorkspace) {
        return res.status(400).json({
          error: 'task.title and task.targetWorkspace are required',
          example: {
            task: {
              title: 'Add health monitoring service',
              description: 'Create a service that checks system health metrics',
              targetWorkspace: 'ownedge_v3',
              scopePaths: ['lib/services/health'],
              complexity: 'medium',
              riskLevel: 'medium',
            }
          }
        });
      }

      // Resolve workspace and scan it live
      const workspace = getWorkspaceByVaultId(knowledgePath, task.targetWorkspace);
      if (!workspace || !workspace.exists) {
        return res.status(404).json({ error: `Workspace "${task.targetWorkspace}" not found or path does not exist` });
      }

      const scan = scanWorkspaceLive(workspace.path);
      const brief = generateMissionBrief(task, scan, knowledgePath);

      res.json({ ok: true, brief });
    } catch (error) {
      console.error('Error generating mission brief:', error);
      res.status(500).json({ error: 'Failed to generate mission brief', details: error.message });
    }
  });

  // Generate a condensed single-prompt version
  app.post('/api/missions/generate-condensed', requireWrite, (req, res) => {
    try {
      const { task } = req.body || {};
      if (!task || !task.title || !task.targetWorkspace) {
        return res.status(400).json({ error: 'task.title and task.targetWorkspace are required' });
      }

      const workspace = getWorkspaceByVaultId(knowledgePath, task.targetWorkspace);
      if (!workspace || !workspace.exists) {
        return res.status(404).json({ error: `Workspace "${task.targetWorkspace}" not found` });
      }

      const scan = scanWorkspaceLive(workspace.path);
      const { prompt, brief } = generateCondensedPrompt(task, scan, knowledgePath);

      res.json({ ok: true, prompt, brief });
    } catch (error) {
      console.error('Error generating condensed prompt:', error);
      res.status(500).json({ error: 'Failed to generate prompt', details: error.message });
    }
  });

  // ─── Execution Engine Endpoints ──────────────────────────────────

  // Run a command in a specific workspace
  app.post(
    '/api/workspace/:vaultId/execute',
    requireWrite,
    requireApproval(APPROVAL_ACTIONS.EXECUTE_IN_WORKSPACE),
    async (req, res) => {
      try {
        const { vaultId } = req.params;
        const workspace = resolveWorkspace(vaultId, res);
        if (!workspace) return;

        const { command, timeoutMs } = req.body || {};
        if (!command) return res.status(400).json({ error: 'command is required' });

        const result = await executionEngine.runInWorkspaceAsync(
          workspace.path,
          command,
          { timeoutMs: timeoutMs || 60000 }
        );

        res.json(result);
      } catch (error) {
        console.error('Error executing in workspace:', error);
        res.status(500).json({ error: 'Execution failed', details: error.message });
      }
    }
  );

  // Run full verification suite on a workspace
  app.post(
    '/api/workspace/:vaultId/verify',
    requireWrite,
    requireApproval(APPROVAL_ACTIONS.VERIFY_WORKSPACE),
    async (req, res) => {
      try {
        const { vaultId } = req.params;
        const workspace = resolveWorkspace(vaultId, res);
        if (!workspace) return;

        const { expectedFiles, runTests, runLint, runBuild } = req.body || {};

        // Get available commands from live scan
        const scan = scanWorkspaceLive(workspace.path);
        const commands = scan.commands || {};

        const verification = await executionEngine.runVerificationSuite(
          workspace.path,
          commands,
          { expectedFiles, runTests, runLint, runBuild }
        );

        res.json(verification);
      } catch (error) {
        console.error('Error verifying workspace:', error);
        res.status(500).json({ error: 'Verification failed', details: error.message });
      }
    }
  );

  // Check git status of a workspace (read-only, no approval needed)
  app.get('/api/workspace/:vaultId/git-status', requireRead, (req, res) => {
    try {
      const { vaultId } = req.params;
      const workspace = resolveWorkspace(vaultId, res);
      if (!workspace) return;

      const gitStatus = executionEngine.verifyGitStatus(workspace.path);
      res.json(gitStatus);
    } catch (error) {
      console.error('Error getting git status:', error);
      res.status(500).json({ error: 'Failed to get git status', details: error.message });
    }
  });

  // Read a file from a workspace (read-only)
  app.get('/api/workspace/:vaultId/file', requireRead, (req, res) => {
    try {
      const { vaultId } = req.params;
      const workspace = resolveWorkspace(vaultId, res);
      if (!workspace) return;

      const { path: filePath } = req.query;
      if (!filePath) return res.status(400).json({ error: 'path query parameter is required' });

      const result = executionEngine.readWorkspaceFile(workspace.path, filePath);
      res.json(result);
    } catch (error) {
      console.error('Error reading workspace file:', error);
      res.status(500).json({ error: 'Failed to read file', details: error.message });
    }
  });

  // ─── Mission Tracking Endpoints ──────────────────────────────────

  // List all tracked missions
  app.get('/api/missions', requireRead, (req, res) => {
    try {
      res.json(executionEngine.listMissions());
    } catch (error) {
      res.status(500).json({ error: 'Failed to list missions' });
    }
  });

  // Get a specific mission status
  app.get('/api/missions/:missionId', requireRead, (req, res) => {
    try {
      const mission = executionEngine.getMission(req.params.missionId);
      if (!mission) return res.status(404).json({ error: 'Mission not found' });
      res.json(mission.getSummary());
    } catch (error) {
      res.status(500).json({ error: 'Failed to get mission' });
    }
  });

  // Create and start tracking a mission from a brief
  app.post('/api/missions/start', requireWrite, (req, res) => {
    try {
      const { brief } = req.body || {};
      if (!brief || !brief.missionId) {
        return res.status(400).json({ error: 'brief is required (generate one via /api/missions/generate first)' });
      }

      const tracker = executionEngine.createMission(brief);
      tracker.startMission();

      res.json({ ok: true, mission: tracker.getSummary() });
    } catch (error) {
      console.error('Error starting mission:', error);
      res.status(500).json({ error: 'Failed to start mission', details: error.message });
    }
  });

  // ─── Antigravity Mission Hand-off ────────────────────────────────────

  /**
   * Format a mission brief as a markdown file for Antigravity agent consumption
   */
  function formatMissionBriefMarkdown(brief) {
    let md = `# Antigravity Mission Brief\n\n`;
    md += `**Mission ID:** ${brief.missionId}\n`;
    md += `**Generated:** ${brief.metadata.generatedAt}\n\n`;
    md += `---\n\n`;
    md += `## Mission Overview\n\n`;
    md += `**Title:** ${brief.title}\n\n`;
    md += `**Target Workspace:** ${brief.targetWorkspace}\n`;
    md += `**Workspace Path:** \`${brief.workspacePath}\`\n`;
    md += `**Technology:** ${brief.technology}\n`;
    md += `**Chain Type:** ${brief.chainType}\n\n`;
    md += `**Complexity:** ${brief.metadata.complexity}\n`;
    md += `**Risk Level:** ${brief.metadata.riskLevel}\n\n`;

    if (brief.metadata.scopePaths && brief.metadata.scopePaths.length > 0) {
      md += `**Scope Paths:**\n`;
      brief.metadata.scopePaths.forEach(p => {
        md += `- \`${p}\`\n`;
      });
      md += `\n`;
    }

    if (brief.metadata.workspaceHasUncommittedChanges) {
      md += `> **⚠️ WARNING:** Workspace has uncommitted changes. Proceed with caution.\n\n`;
    }

    md += `---\n\n`;
    md += `## Execution Flow\n\n`;

    brief.executionMode.steps.forEach(step => {
      md += `### Phase ${step.phase}: ${step.description}\n`;
      md += `**Mode:** ${step.mode}\n`;
      md += `**Agents:** ${step.agents.join(', ')}\n\n`;
    });

    md += `---\n\n`;
    md += `## Agent Details\n\n`;

    brief.agents.forEach(agent => {
      md += `### Agent: ${agent.id}\n\n`;
      md += `**Role:** ${agent.role}\n\n`;
      md += `**Personality:** ${agent.personality}\n\n`;
      md += `**Scope:** ${agent.scope}\n\n`;

      if (agent.hasSocratic) {
        md += `**Uses Socratic Method:** Yes\n\n`;
      }

      md += `#### Full RAPS Prompt\n\n`;
      md += `\`\`\`\n${agent.prompt}\n\`\`\`\n\n`;
      md += `---\n\n`;
    });

    md += `## Instructions for Antigravity Agent\n\n`;
    md += `1. Read this entire brief carefully\n`;
    md += `2. Execute agents in the order specified by the execution flow\n`;
    md += `3. Follow each agent's RAPS prompt exactly\n`;
    md += `4. For agents with Socratic method, answer questions before proceeding\n`;
    md += `5. Stay within the defined scope paths\n`;
    md += `6. Report back when complete or if you encounter blockers\n\n`;
    md += `---\n\n`;
    md += `*This mission brief was generated by Control Tower and is ready for autonomous execution.*\n`;

    return md;
  }

  /**
   * Write a mission brief to the target workspace for Antigravity agent pickup
   */
  app.post('/api/workspace/:vaultId/antigravity-mission', requireWrite, (req, res) => {
    try {
      const { vaultId } = req.params;
      const { brief } = req.body;

      if (!brief || !brief.missionId) {
        return res.status(400).json({ error: 'brief is required (generate one via /api/missions/generate first)' });
      }

      // Resolve workspace
      const workspace = workspaceRegistry.getWorkspaceByVaultId(knowledgePath, vaultId);
      const validation = workspaceRegistry.validateWorkspaceAccess(workspace);

      if (!validation.ok) {
        return res.status(validation.status).json({
          error: validation.error,
          details: validation.details
        });
      }

      // Generate markdown
      const markdown = formatMissionBriefMarkdown(brief);

      // Write to workspace root
      const missionFilePath = path.join(workspace.path, '.antigravity-mission.md');
      fs.writeFileSync(missionFilePath, markdown, 'utf8');

      console.log(`📬 Antigravity mission written to: ${missionFilePath}`);

      res.json({
        ok: true,
        filePath: missionFilePath,
        message: 'Mission brief successfully written to workspace for Antigravity agent pickup'
      });
    } catch (error) {
      console.error('Error writing Antigravity mission:', error);
      res.status(500).json({ error: 'Failed to write mission file', details: error.message });
    }
  });


  function invalidateGraphCache() {
    cachedGraph = null;
    lastScanTime = null;
  }

  const fileWatcher = new FileWatcher(knowledgePath, () => {
    invalidateGraphCache();
  });

  return {
    app,
    fileWatcher,
    invalidateGraphCache,
    knowledgePath,
    accessControlSummary: accessControl.summary,
  };
}

function startServer(options = {}) {
  const port = Number(options.port || process.env.PORT || DEFAULT_PORT);
  const { app, fileWatcher, knowledgePath, accessControlSummary } = createApp(options);

  const server = app.listen(port, () => {
    // Start watching for pipeline resumes (Antigravity mission results)
    startPipelineWatcher(knowledgePath);

    console.log(`Control Tower API running on http://localhost:${port}`);
    console.log(`Knowledge Vault: ${knowledgePath}`);
    console.log(`Access control: ${accessControlSummary.authDisabled ? 'disabled' : 'enabled'} (${accessControlSummary.tokenCount} token(s))`);

    // Start the file watcher
    fileWatcher.start();
  });
  return { app, server, fileWatcher };
}

if (require.main === module) {
  startServer();
}

module.exports = {
  APPROVAL_ACTIONS,
  createApp,
  startServer,
};
