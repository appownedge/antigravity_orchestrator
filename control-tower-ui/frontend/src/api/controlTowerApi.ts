const API_BASE_URL = 'http://localhost:3001';
const API_TOKEN = import.meta.env.VITE_CONTROL_TOWER_TOKEN as string | undefined;

export type ApprovalAction = 'save_sections' | 'run_progress_scan' | 'generate_ai_plan' | 'execute_in_workspace' | 'verify_workspace';

export interface NodeData {
    label: string;
    vaultId?: string;
    lane: 'green' | 'amber' | 'red' | null;
    locked: boolean;
    contractVersion?: string;
    activeFeatures?: string[];
    ecosystem?: string;
    status?: string;
    path: string;
}

export interface GraphNode {
    id: string;
    type: 'workspace' | 'feature' | 'ideation' | 'contract';
    data: NodeData;
}

export interface GraphEdge {
    id: string;
    source: string;
    target: string;
    type: string;
}

export interface GraphData {
    nodes: GraphNode[];
    edges: GraphEdge[];
}

export type SectionStatus = 'planned' | 'in_progress' | 'blocked' | 'done';
export type RiskLane = 'green' | 'amber' | 'red';

export interface WorkspaceSection {
    id: string;
    name: string;
    status: SectionStatus;
    risk: RiskLane;
    whatItIs?: string;
    paths: string[]; // folder/file prefixes relative to workspace root
    dependsOn: string[]; // other section ids
    doneMeans: string[]; // plain-English checklist
    notes?: string;
}

export interface WorkspaceSectionsDoc {
    workspaceVaultId: string;
    updatedAt: string | null;
    sections: WorkspaceSection[];
}

export interface WorkspaceIndexFile {
    path: string;
    size: number;
    mtimeMs: number;
    readable: boolean;
}

export interface WorkspaceIndexResponse {
    workspace: {
        name: string;
        vaultId: string;
        path: string;
        exists: boolean;
        ecosystem?: string;
        contractVersion?: string;
    };
    index: {
        rootPath: string;
        startedAt: number;
        finishedAt: number;
        totals: { files: number; folders: number; skipped: number };
        files: WorkspaceIndexFile[];
        importantFiles: WorkspaceIndexFile[];
        topFolders: { name: string; count: number }[];
        warnings: string[];
    };
}

export interface ProgressScanResult {
    sectionId: string;
    name: string;
    status: SectionStatus;
    changedSinceLastScan: boolean;
    recentChanges: { path: string; mtimeMs: number }[];
}

export interface WorkspaceProgressScanResponse {
    workspace: WorkspaceIndexResponse['workspace'];
    scannedAt: string;
    sinceMs: number;
    results: ProgressScanResult[];
}

interface ApprovalResponse {
    ok: boolean;
    approval: {
        token: string;
        action: ApprovalAction;
        vaultId: string;
        expiresAt: string;
    };
}

function createHeaders(options: { json?: boolean; approvalToken?: string } = {}) {
    const headers: Record<string, string> = {};
    if (options.json) headers['Content-Type'] = 'application/json';
    if (API_TOKEN) headers['Authorization'] = `Bearer ${API_TOKEN}`;
    if (options.approvalToken) headers['x-control-tower-approval'] = options.approvalToken;
    return headers;
}

async function requestApproval(vaultId: string, action: ApprovalAction): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/api/approvals/request`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify({
            vaultId,
            action,
            reason: `UI request for ${action}`,
        }),
    });

    if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.details || err.error || 'Failed to request approval');
    }

    const payload = await response.json() as ApprovalResponse;
    return payload.approval.token;
}

export async function fetchGraph(): Promise<GraphData> {
    const response = await fetch(`${API_BASE_URL}/api/graph`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch graph');
    }
    return response.json();
}

export async function fetchNode(type: string, id: string) {
    const response = await fetch(`${API_BASE_URL}/api/node/${type}/${id}`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch node');
    }
    return response.json();
}

export async function fetchWorkspaceIndex(vaultId: string): Promise<WorkspaceIndexResponse> {
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/index`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to index workspace');
    }
    return response.json();
}

export async function fetchWorkspaceSections(vaultId: string): Promise<WorkspaceSectionsDoc> {
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/sections`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch workspace sections');
    }
    return response.json();
}

export interface NodeCreationData {
    name: string;
    description: string;
    vaultId?: string;
}

export async function createNode(type: 'feature' | 'ideation', data: NodeCreationData): Promise<{ ok: boolean; id: string; filePath: string }> {
    const response = await fetch(`${API_BASE_URL}/api/node/create`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify({ type, ...data }),
    });

    if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.details || err.error || 'Failed to create node');
    }

    return response.json();
}

export async function saveWorkspaceSections(vaultId: string, doc: WorkspaceSectionsDoc) {
    const approvalToken = await requestApproval(vaultId, 'save_sections');
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/sections`, {
        method: 'POST',
        headers: createHeaders({ json: true, approvalToken }),
        body: JSON.stringify({ sections: doc.sections }),
    });
    if (!response.ok) {
        throw new Error('Failed to save workspace sections');
    }
    return response.json();
}

export async function scanWorkspaceProgress(vaultId: string): Promise<WorkspaceProgressScanResponse> {
    const approvalToken = await requestApproval(vaultId, 'run_progress_scan');
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/progress-scan`, {
        method: 'POST',
        headers: createHeaders({ approvalToken }),
    });
    if (!response.ok) {
        throw new Error('Failed to scan workspace progress');
    }
    return response.json();
}

export interface AIGeneratedPlan {
    sectionId: string;
    recommendedModel: string;
    reasoning: string;
    steps: Array<{
        id: string;
        description: string;
        status: 'planned' | 'in-progress' | 'completed';
        assignedModel: string;
    }>;
    prompts: Array<{
        model: string;
        label: string;
        prompt: string;
    }>;
    canWorkInParallel: string[];
    generatedBy: string;
    generatedAt: string;
}

export interface WorkspaceHealthResponse {
    workspaceId: string;
    healthScore: number;
    status: 'healthy' | 'warning' | 'critical' | 'unknown';
    metrics: {
        deployment: { daysSinceLastDeploy: number | null; lastDeployedAt: string | null };
        testing: { coverage: number; passingTests: number; totalTests: number };
        agents: { successRate: number; totalRuns: number; failedRuns: number };
        alerts: { critical: number; high: number; total: number };
    };
    lastUpdated: string;
    error?: string;
}

export interface SpecializedAgent {
    id: string;
    name: string;
    description: string;
    model: string;
    icon: string;
    framework: string;
    hasWebAccess?: boolean;
}

export interface InvokeAgentResponse {
    ok: boolean;
    agent: SpecializedAgent;
    generatedPrompt: string;
    instruction?: string;
}

export async function generateAIPlan(
    vaultId: string,
    section: WorkspaceSection,
    allSections: WorkspaceSection[]
): Promise<AIGeneratedPlan> {
    const approvalToken = await requestApproval(vaultId, 'generate_ai_plan');
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/ai/generate-plan`, {
        method: 'POST',
        headers: createHeaders({ json: true, approvalToken }),
        body: JSON.stringify({ section, allSections }),
    });
    if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.details || 'AI generation failed');
    }
    return response.json();
}

export async function fetchWorkspaceHealth(workspaceId: string): Promise<WorkspaceHealthResponse> {
    const response = await fetch(`${API_BASE_URL}/api/workspace/${workspaceId}/health`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch workspace health');
    }
    return response.json();
}

export async function fetchAgents(): Promise<SpecializedAgent[]> {
    const response = await fetch(`${API_BASE_URL}/api/agents`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch agents');
    }
    return response.json();
}

export async function invokeAgent(agentId: string, context: { subject: string; details: string }): Promise<InvokeAgentResponse> {
    const response = await fetch(`${API_BASE_URL}/api/agents/${agentId}/invoke`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify({ context }),
    });
    if (!response.ok) {
        throw new Error('Failed to invoke agent');
    }
    return response.json();
}

export async function syncKnowledge(options?: {
    vaultId?: string;
    workspacePath?: string;
    workspaceName?: string;
    usePipeline?: boolean;
}) {
    const response = await fetch(`${API_BASE_URL}/api/knowledge/sync`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify(options || {}),
    });
    if (!response.ok) {
        throw new Error('Failed to sync knowledge');
    }
    return response.json();
}

export interface PipelineAgentStatus {
    id: string;
    name: string;
    icon: string;
    status: 'pending' | 'running' | 'done' | 'error';
    startedAt: string | null;
    completedAt: string | null;
    error: string | null;
}

export interface PipelineStatus {
    id: string;
    vaultId: string;
    status: 'running' | 'done' | 'error';
    startedAt: string;
    completedAt: string | null;
    currentAgent: string | null;
    agents: PipelineAgentStatus[];
    error: string | null;
}

export async function getSyncPipelineStatus(pipelineId: string): Promise<PipelineStatus> {
    const response = await fetch(`${API_BASE_URL}/api/knowledge/sync/status/${pipelineId}`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to get pipeline status');
    }
    return response.json();
}

// ─── Live Workspace Scanner Types & API ─────────────────────────────

export interface LiveGitStatus {
    initialized: boolean;
    branch: string | null;
    lastCommit: {
        message: string | null;
        date: string | null;
        author: string | null;
    } | null;
    totalCommits: number;
    uncommittedChanges: {
        total: number;
        modified: number;
        added: number;
        deleted: number;
        files: string[];
    };
    hasUncommittedChanges: boolean;
    remoteUrl: string | null;
}

export interface WorkspaceTooling {
    skills: Array<{ name: string; hasDefinition: boolean; path?: string; details?: unknown }>;
    mcpServers: Array<{ name: string; type: string; command?: string }>;
    hasClaudeMd: boolean;
}

export interface WorkspaceCommands {
    test: string | null;
    build: string | null;
    lint: string | null;
    dev: string | null;
}

export interface LiveWorkspaceScan {
    path: string;
    exists: boolean;
    projectTypes: string[];
    git: LiveGitStatus;
    tooling: WorkspaceTooling;
    structure: {
        topLevel: Array<{ name: string; isDirectory: boolean; size: number | null }>;
        keyFiles: string[];
    };
    commands: WorkspaceCommands;
    scannedAt: string;
    // Merged from status.yaml
    name?: string;
    ecosystem?: string;
    contractVersion?: string;
    activeFeatures?: string[];
    status?: string;
    error?: string;
}

export interface LiveScanAllResponse {
    scannedAt: string;
    workspaceCount: number;
    workspaces: Record<string, LiveWorkspaceScan>;
}

export async function fetchLiveScanAll(): Promise<LiveScanAllResponse> {
    const response = await fetch(`${API_BASE_URL}/api/workspaces/live-scan`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to scan workspaces');
    }
    return response.json();
}

export async function fetchLiveScan(vaultId: string): Promise<{ workspace: WorkspaceIndexResponse['workspace']; scan: LiveWorkspaceScan }> {
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/live-scan`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to scan workspace');
    }
    return response.json();
}

// ─── Git Status API ─────────────────────────────────────────────────

export interface GitStatusResponse {
    type: string;
    branch: string;
    changedFiles: string[];
    changeCount: number;
    diffSummary: string;
    hasChanges: boolean;
}

export async function fetchGitStatus(vaultId: string): Promise<GitStatusResponse> {
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/git-status`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch git status');
    }
    return response.json();
}

// ─── RAPS Mission Brief Types & API ─────────────────────────────────

export interface MissionAgent {
    id: string;
    role: string;
    personality: string;
    scope: string;
    hasSocratic: boolean;
    prompt: string;
}

export interface MissionExecutionStep {
    phase: number;
    agents: string[];
    mode: 'sequential' | 'parallel';
    description: string;
}

export interface MissionBrief {
    missionId: string;
    title: string;
    targetWorkspace: string;
    workspacePath: string;
    chainType: 'full_chain' | 'standard_chain' | 'quick_chain';
    technology: string;
    executionMode: { steps: MissionExecutionStep[] };
    agents: MissionAgent[];
    metadata: {
        generatedAt: string;
        complexity: string;
        riskLevel: string;
        scopePaths: string[];
        workspaceHasUncommittedChanges: boolean;
    };
}

export interface MissionTask {
    title: string;
    description: string;
    targetWorkspace: string;
    scopePaths?: string[];
    complexity?: 'low' | 'medium' | 'high';
    riskLevel?: 'low' | 'medium' | 'high' | 'critical';
}

export async function generateMission(task: MissionTask): Promise<{ ok: boolean; brief: MissionBrief }> {
    const response = await fetch(`${API_BASE_URL}/api/missions/generate`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify({ task }),
    });
    if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.details || err.error || 'Failed to generate mission');
    }
    return response.json();
}

export async function generateCondensedMission(task: MissionTask): Promise<{ ok: boolean; prompt: string; brief: MissionBrief }> {
    const response = await fetch(`${API_BASE_URL}/api/missions/generate-condensed`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify({ task }),
    });
    if (!response.ok) {
        throw new Error('Failed to generate condensed mission');
    }
    return response.json();
}

// ─── Mission Tracking API ───────────────────────────────────────────

export interface MissionSummary {
    missionId: string;
    title: string;
    targetWorkspace: string;
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
    startedAt: string | null;
    completedAt: string | null;
    agents: Array<{
        id: string;
        status: string;
        startedAt: string | null;
        completedAt: string | null;
        success: boolean | null;
    }>;
    verification: {
        verdict: { status: string; issues: Array<{ severity: string; source: string; message: string }> };
        durationMs: number;
    } | null;
    log: Array<{ timestamp: string; level: string; message: string }>;
}

export async function fetchMissions(): Promise<MissionSummary[]> {
    const response = await fetch(`${API_BASE_URL}/api/missions`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch missions');
    }
    return response.json();
}

export async function fetchMission(missionId: string): Promise<MissionSummary> {
    const response = await fetch(`${API_BASE_URL}/api/missions/${missionId}`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to fetch mission');
    }
    return response.json();
}

export async function startMission(brief: MissionBrief): Promise<{ ok: boolean; mission: MissionSummary }> {
    const response = await fetch(`${API_BASE_URL}/api/missions/start`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify({ brief }),
    });
    if (!response.ok) {
        throw new Error('Failed to start mission');
    }
    return response.json();
}

/**
 * Send a mission brief to Antigravity agent via file drop
 */
export async function sendMissionToAntigravity(vaultId: string, brief: MissionBrief): Promise<{ ok: boolean; filePath: string; message: string }> {
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/antigravity-mission`, {
        method: 'POST',
        headers: createHeaders({ json: true }),
        body: JSON.stringify({ brief }),
    });
    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to send mission to Antigravity');
    }
    return response.json();
}


// ─── Workspace File Reading API ─────────────────────────────────────

export async function fetchWorkspaceFile(vaultId: string, filePath: string): Promise<{ success: boolean; path: string; content?: string; error?: string }> {
    const response = await fetch(`${API_BASE_URL}/api/workspace/${vaultId}/file?path=${encodeURIComponent(filePath)}`, {
        headers: createHeaders(),
    });
    if (!response.ok) {
        throw new Error('Failed to read file');
    }
    return response.json();
}

