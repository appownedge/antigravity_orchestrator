import { useState } from 'react';
import type { GraphNode, LiveWorkspaceScan } from '../../api/controlTowerApi';
import { HealthMetricTile } from './HealthMetricTile';
import { IssueListItem } from './IssueListItem';
import { SecurityAlert } from './SecurityAlert';
import { ActivityTimeline } from './ActivityTimeline';
import { MissionControlTab } from './MissionControlTab';

interface WorkspaceDetailPanelProps {
    workspace: GraphNode;
    liveScan?: LiveWorkspaceScan;
    onOpenWorkspace: () => void;
}

/** Derive display data from a live workspace scan */
function getWorkspaceData(workspace: GraphNode, scan?: LiveWorkspaceScan) {
    const label = workspace.data.label || 'Workspace';

    if (!scan || !scan.exists) {
        return {
            version: 'unknown',
            status: 'offline',
            description: `Workspace ${label} could not be scanned.`,
            projectTypes: [] as string[],
            health: { built: 0, inProgress: 0, needsFix: 0, notImplemented: 0 },
            issues: [] as Array<{ title: string; filePath: string; severity: 'critical' | 'high' | 'medium' | 'low' }>,
            security: null as { title: string; description: string; severity: 'critical' | 'high' | 'medium' | 'low'; tags: string[] } | null,
            activity: [] as Array<{ title: string; timestamp: string; metadata?: string; type: 'error' | 'success' | 'info' | 'neutral'; errorDetail?: string }>,
            toolingSummary: '',
        };
    }

    // Project type badge
    const types = scan.projectTypes || [];
    const typeLabel = types.length > 0 ? types.join(' + ') : 'Unknown';

    // Git branch as version proxy
    const branch = scan.git?.branch || null;
    const version = branch ? `branch: ${branch}` : 'no git';

    // Status from git state
    const uncommitted = scan.git?.uncommittedChanges?.total ?? 0;
    const status = uncommitted > 0 ? `${uncommitted} uncommitted changes` : 'clean';

    // Description from project types and path
    const descParts = [`${typeLabel} project at ${scan.path}.`];
    if (scan.tooling?.hasClaudeMd) descParts.push('Has CLAUDE.md project instructions.');
    if (scan.tooling?.skills?.length) descParts.push(`${scan.tooling.skills.length} skill(s) available.`);
    if (scan.tooling?.mcpServers?.length) descParts.push(`${scan.tooling.mcpServers.length} MCP server(s) connected.`);
    const description = descParts.join(' ');

    // Health metrics from git changes breakdown
    const modified = scan.git?.uncommittedChanges?.modified ?? 0;
    const added = scan.git?.uncommittedChanges?.added ?? 0;
    const deleted = scan.git?.uncommittedChanges?.deleted ?? 0;
    const totalCommits = scan.git?.totalCommits ?? 0;

    const health = {
        built: totalCommits,
        inProgress: modified,
        needsFix: deleted,
        notImplemented: added,
    };

    // Issues: show uncommitted files as issues
    const changedFiles = scan.git?.uncommittedChanges?.files || [];
    const issues = changedFiles.slice(0, 5).map((file) => {
        const isNew = file.startsWith('??') || file.startsWith('A ');
        const isDeleted = file.startsWith(' D') || file.startsWith('D ');
        const filePath = file.slice(3).trim();

        return {
            title: isDeleted ? `Deleted: ${filePath}` : isNew ? `New: ${filePath}` : `Modified: ${filePath}`,
            filePath,
            severity: (isDeleted ? 'high' : isNew ? 'low' : 'medium') as 'critical' | 'high' | 'medium' | 'low',
        };
    });

    // Security: flag if too many uncommitted changes
    const security = uncommitted > 100 ? {
        title: 'Large Uncommitted Changes',
        description: `This workspace has ${uncommitted} uncommitted files. This increases risk of data loss and makes it harder to track changes. Consider committing or stashing work.`,
        severity: 'high' as const,
        tags: [`${uncommitted} files`, branch || 'no branch'],
    } : null;

    // Activity from git
    const activity: Array<{ title: string; timestamp: string; metadata?: string; type: 'error' | 'success' | 'info' | 'neutral'; errorDetail?: string }> = [];

    if (scan.git?.lastCommit?.message) {
        const dateStr = scan.git.lastCommit.date
            ? new Date(scan.git.lastCommit.date).toLocaleString() + (scan.git.lastCommit.author ? ` by ${scan.git.lastCommit.author}` : '')
            : 'Unknown date';
        activity.push({
            title: scan.git.lastCommit.message,
            timestamp: dateStr,
            type: 'success',
        });
    }

    if (uncommitted > 0) {
        activity.push({
            title: `${uncommitted} uncommitted changes`,
            timestamp: `Scanned ${new Date(scan.scannedAt).toLocaleTimeString()}`,
            type: uncommitted > 50 ? 'error' : 'info',
        });
    }

    if (scan.commands?.test) {
        activity.push({ title: `Test: ${scan.commands.test}`, timestamp: 'Available', type: 'neutral' });
    }
    if (scan.commands?.build) {
        activity.push({ title: `Build: ${scan.commands.build}`, timestamp: 'Available', type: 'neutral' });
    }

    // Tooling summary
    const toolingParts: string[] = [];
    if (scan.tooling?.skills?.length) toolingParts.push(`${scan.tooling.skills.length} skills`);
    if (scan.tooling?.mcpServers?.length) toolingParts.push(`${scan.tooling.mcpServers.length} MCPs`);
    if (scan.tooling?.hasClaudeMd) toolingParts.push('CLAUDE.md');
    const toolingSummary = toolingParts.join(' \u00B7 ');

    return { version, status, description, projectTypes: types, health, issues, security, activity, toolingSummary };
}

export function WorkspaceDetailPanel({ workspace, liveScan, onOpenWorkspace }: WorkspaceDetailPanelProps) {
    const [activeTab, setActiveTab] = useState<'overview' | 'missions' | 'dependencies' | 'logs'>('overview');
    const data = getWorkspaceData(workspace, liveScan);

    const tabs = [
        { id: 'overview' as const, label: 'Overview' },
        { id: 'missions' as const, label: 'Missions' },
        { id: 'dependencies' as const, label: 'Dependencies' },
        { id: 'logs' as const, label: 'Logs' },
    ];

    const totalItems = data.health.built + data.health.inProgress + data.health.needsFix + data.health.notImplemented;
    const safeTotal = Math.max(totalItems, 1);

    return (
        <section className="flex-1 flex flex-col h-full overflow-y-auto bg-[#070707] relative custom-scrollbar">
            {/* Background Texture */}
            <div className="absolute inset-0 opacity-5 pointer-events-none" style={{
                backgroundImage: "url('data:image/svg+xml,%3Csvg width=\"6\" height=\"6\" viewBox=\"0 0 6 6\" xmlns=\"http://www.w3.org/2000/svg\"%3E%3Cg fill=\"%23ffffff\" fill-opacity=\"0.4\" fill-rule=\"evenodd\"%3E%3Cpath d=\"M5 0h1L0 6V5zM6 5v1H5z\"/%3E%3C/g%3E%3C/svg%3E')",
            }} />

            {/* Header Section */}
            <div className="p-8 pb-4 border-b border-[#27272a] relative z-10">
                <div className="flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-2 mb-2">
                            <span className="text-xs font-mono text-[#d4af35]/80 px-2 py-0.5 rounded bg-[#d4af35]/10 border border-[#d4af35]/20">
                                {data.version}
                            </span>
                            <span className="text-xs text-gray-500">{data.status}</span>
                            {data.projectTypes.map((t) => (
                                <span key={t} className="text-xs text-gray-500 px-1.5 py-0.5 rounded bg-[#1c1c1c] border border-[#27272a]">
                                    {t}
                                </span>
                            ))}
                        </div>
                        <h1 className="text-3xl font-bold text-white tracking-tight mb-2">{workspace.data.label}</h1>
                        <p className="text-gray-400 max-w-xl text-sm leading-relaxed">{data.description}</p>
                        {data.toolingSummary && (
                            <p className="text-xs text-[#d4af35]/60 mt-1">{data.toolingSummary}</p>
                        )}
                    </div>
                    <button
                        onClick={onOpenWorkspace}
                        className="bg-[#d4af35] hover:bg-yellow-500 text-black font-semibold px-6 py-3 rounded-lg shadow-glow-strong hover:shadow-glow transition-all flex items-center gap-2 group"
                    >
                        <span>Open Workspace</span>
                        <span className="material-icons-round text-lg group-hover:translate-x-0.5 transition-transform">
                            arrow_forward
                        </span>
                    </button>
                </div>

                {/* Tab Navigation */}
                <div className="flex gap-6 mt-8 border-b border-[#27272a]">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`pb-3 text-sm font-medium transition-colors ${activeTab === tab.id
                                    ? 'text-white border-b-2 border-[#d4af35]'
                                    : 'text-gray-500 hover:text-gray-300'
                                }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Content Grid */}
            {activeTab === 'overview' && (
                <div className="p-8 grid grid-cols-12 gap-8 relative z-10">
                    {/* Left Details Column */}
                    <div className="col-span-8 space-y-8">
                        {/* Health Summary Tiles */}
                        <div className="grid grid-cols-4 gap-4">
                            <HealthMetricTile label="COMMITS" value={data.health.built} icon="check_circle" color="green" progress={Math.round((data.health.built / safeTotal) * 100)} />
                            <HealthMetricTile label="MODIFIED" value={data.health.inProgress} icon="edit" color="blue" progress={Math.round((data.health.inProgress / safeTotal) * 100)} />
                            <HealthMetricTile label="DELETED" value={data.health.needsFix} icon="delete" color="yellow" progress={Math.round((data.health.needsFix / safeTotal) * 100)} />
                            <HealthMetricTile label="NEW FILES" value={data.health.notImplemented} icon="add_circle" color="gray" progress={Math.round((data.health.notImplemented / safeTotal) * 100)} />
                        </div>

                        {/* Top Issues */}
                        <div className="bg-[#121212] border border-[#27272a] rounded-xl p-6">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="font-semibold text-lg text-white">Uncommitted Changes</h3>
                                <span className="text-sm text-gray-500">
                                    {data.issues.length > 0
                                        ? `Showing ${data.issues.length} of ${liveScan?.git?.uncommittedChanges?.total ?? 0}`
                                        : 'Clean workspace'}
                                </span>
                            </div>
                            <div className="space-y-4">
                                {data.issues.length > 0 ? (
                                    data.issues.map((issue, index) => (
                                        <IssueListItem key={index} {...issue} />
                                    ))
                                ) : (
                                    <div className="text-center py-6 text-gray-500">
                                        <span className="material-icons-round text-3xl mb-2 opacity-50">check_circle</span>
                                        <p className="text-sm">No uncommitted changes</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Security Alert */}
                        {data.security && <SecurityAlert {...data.security} />}
                    </div>

                    {/* Right Sidebar Column (Activity) */}
                    <div className="col-span-4 pl-4 border-l border-[#27272a] border-dashed border-opacity-30">
                        <h3 className="font-semibold text-white mb-6 flex items-center gap-2">
                            <span className="material-icons-round text-gray-500 text-lg">history</span>
                            Recent Activity
                        </h3>
                        {data.activity.length > 0 ? (
                            <ActivityTimeline events={data.activity} />
                        ) : (
                            <div className="text-center py-6 text-gray-500">
                                <p className="text-sm">No activity detected</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Missions Tab */}
            {activeTab === 'missions' && (
                <MissionControlTab workspace={workspace} liveScan={liveScan} />
            )}

            {/* Placeholder for other tabs */}
            {activeTab !== 'overview' && activeTab !== 'missions' && (
                <div className="p-8 flex items-center justify-center text-gray-500">
                    <div className="text-center">
                        <span className="material-icons-round text-4xl mb-2 opacity-50">construction</span>
                        <p className="text-sm">
                            {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} view coming soon
                        </p>
                    </div>
                </div>
            )}
        </section>
    );
}
