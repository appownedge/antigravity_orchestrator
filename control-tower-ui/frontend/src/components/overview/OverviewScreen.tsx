import { useState, useMemo, useEffect } from 'react';
import type { GraphData, GraphNode, LiveScanAllResponse, LiveWorkspaceScan } from '../../api/controlTowerApi';
import { fetchLiveScanAll } from '../../api/controlTowerApi';
import { WorkspaceCard } from './WorkspaceCard';
import { WorkspaceDetailPanel } from './WorkspaceDetailPanel';

type SortOption = 'lastUpdated' | 'name' | 'risk';

/** Derive risk/status/issue data from a real live scan */
function deriveWorkspaceMetrics(scan: LiveWorkspaceScan | undefined) {
  if (!scan || !scan.exists) {
    return {
      riskLevel: 'stable' as const,
      issueCount: 0,
      status: 'idle' as const,
      lastUpdated: 'unknown',
      lastUpdatedTimestamp: 0,
    };
  }

  // Determine risk from uncommitted changes
  const uncommitted = scan.git?.uncommittedChanges?.total ?? 0;
  let riskLevel: 'high' | 'medium' | 'low' | 'stable' = 'stable';
  if (uncommitted > 100) riskLevel = 'high';
  else if (uncommitted > 20) riskLevel = 'medium';
  else if (uncommitted > 0) riskLevel = 'low';

  // Status: active if recent changes exist
  const status: 'active' | 'idle' = scan.git?.hasUncommittedChanges ? 'active' : 'idle';

  // Last updated from git commit date or scan time
  const commitDate = scan.git?.lastCommit?.date;
  let lastUpdated = 'never';
  let lastUpdatedTimestamp = 0;

  if (commitDate) {
    const date = new Date(commitDate);
    lastUpdatedTimestamp = date.getTime();
    const diffMs = Date.now() - lastUpdatedTimestamp;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) lastUpdated = 'just now';
    else if (diffMins < 60) lastUpdated = `${diffMins}m ago`;
    else if (diffHours < 24) lastUpdated = `${diffHours}h ago`;
    else lastUpdated = `${diffDays}d ago`;
  }

  return {
    riskLevel,
    issueCount: uncommitted,
    status,
    lastUpdated,
    lastUpdatedTimestamp,
  };
}

export function OverviewScreen(props: {
  graph: GraphData;
  onSelectWorkspace: (workspace: GraphNode) => void;
}) {
  const { graph, onSelectWorkspace } = props;
  const workspaces = graph.nodes.filter((n) => n.type === 'workspace');

  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>(workspaces[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('lastUpdated');
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [liveScan, setLiveScan] = useState<LiveScanAllResponse | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const selectedWorkspace = workspaces.find((w) => w.id === selectedWorkspaceId) || workspaces[0];

  // Fetch live scan data on mount
  useEffect(() => {
    fetchLiveScanAll()
      .then(setLiveScan)
      .catch((err) => setScanError(err.message));
  }, []);

  // Map workspace graph node names to live scan data
  const getLiveScanForWorkspace = (ws: GraphNode): LiveWorkspaceScan | undefined => {
    if (!liveScan) return undefined;
    const label = ws.data.label || '';
    // Try exact match first, then case-insensitive
    return liveScan.workspaces[label] || Object.values(liveScan.workspaces).find(
      (s) => s.name?.toLowerCase() === label.toLowerCase()
    );
  };

  // Filter and sort workspaces
  const filteredAndSortedWorkspaces = useMemo(() => {
    let filtered = workspaces;

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((w) => w.data.label?.toLowerCase().includes(query));
    }

    // Apply sorting
    const sorted = [...filtered].sort((a, b) => {
      const aData = deriveWorkspaceMetrics(getLiveScanForWorkspace(a));
      const bData = deriveWorkspaceMetrics(getLiveScanForWorkspace(b));

      switch (sortBy) {
        case 'lastUpdated':
          return bData.lastUpdatedTimestamp - aData.lastUpdatedTimestamp;
        case 'name':
          return (a.data.label || '').localeCompare(b.data.label || '');
        case 'risk': {
          const riskOrder = { high: 0, medium: 1, low: 2, stable: 3 };
          return riskOrder[aData.riskLevel] - riskOrder[bData.riskLevel];
        }
        default:
          return 0;
      }
    });

    return sorted;
  }, [workspaces, searchQuery, sortBy, liveScan]);

  const sortOptions = [
    { value: 'lastUpdated' as const, label: 'Last Updated' },
    { value: 'name' as const, label: 'Name' },
    { value: 'risk' as const, label: 'Risk Level' },
  ];

  const currentSortLabel = sortOptions.find((opt) => opt.value === sortBy)?.label || 'Last Updated';

  return (
    <div className="h-screen w-screen bg-[#070707] text-slate-100 overflow-hidden flex flex-col">
      {/* Top Navigation Bar */}
      <header className="h-16 border-b border-[#27272a] flex items-center justify-between px-6 bg-[#121212]/50 backdrop-blur-sm sticky top-0 z-50">
        {/* Left: Branding */}
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-[#d4af35]/20 flex items-center justify-center border border-[#d4af35]/30">
              <span className="material-icons-round text-[#d4af35] text-xl">dataset</span>
            </div>
            <h1 className="font-bold text-lg tracking-tight text-white">Orchestrator</h1>
          </div>
          <div className="h-4 w-px bg-[#27272a]" />
          <h2 className="text-gray-400 font-medium">Workspaces</h2>
          {/* Live scan indicator */}
          {liveScan && (
            <div className="flex items-center gap-1.5 text-xs text-green-500/80">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              Live
            </div>
          )}
          {scanError && (
            <div className="flex items-center gap-1.5 text-xs text-red-400/80">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
              Offline
            </div>
          )}
        </div>

        {/* Center: Search */}
        <div className="flex-1 max-w-lg mx-6">
          <div className="relative group">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-500 group-focus-within:text-[#d4af35] transition-colors">
              <span className="material-icons-round text-xl">search</span>
            </span>
            <input
              className="w-full bg-[#1c1c1c] border border-[#27272a] rounded-lg py-2 pl-10 pr-4 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-[#d4af35]/50 focus:ring-1 focus:ring-[#d4af35]/50 transition-all"
              placeholder="Search workspaces..."
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Right: Actions & User */}
        <div className="flex items-center gap-4">
          <div className="relative">
            <button
              onClick={() => setShowSortDropdown(!showSortDropdown)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#27272a] hover:border-gray-600 bg-[#1c1c1c] text-xs text-gray-300 transition-colors"
            >
              <span>Sort: {currentSortLabel}</span>
              <span className="material-icons-round text-sm">keyboard_arrow_down</span>
            </button>
            {showSortDropdown && (
              <div className="absolute right-0 mt-2 w-48 bg-[#1c1c1c] border border-[#27272a] rounded-lg shadow-lg overflow-hidden z-50">
                {sortOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      setSortBy(option.value);
                      setShowSortDropdown(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-sm transition-colors ${sortBy === option.value
                        ? 'bg-[#d4af35]/10 text-[#d4af35]'
                        : 'text-gray-300 hover:bg-[#27272a]'
                      }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-gray-700 to-gray-600 border border-gray-600 flex items-center justify-center">
            <span className="material-icons-round text-gray-300 text-sm">person</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex overflow-hidden">
        {/* Left Column: Workspace List */}
        <aside className="w-[400px] border-r border-[#27272a] flex flex-col bg-[#121212]/30 overflow-y-auto custom-scrollbar">
          <div className="p-6 space-y-4">
            {/* Section Label */}
            <div className="flex justify-between items-end mb-2">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                All Workspaces ({filteredAndSortedWorkspaces.length})
              </span>
              <button className="text-[#d4af35] text-xs hover:underline">View Archived</button>
            </div>

            {/* Workspace Cards */}
            {filteredAndSortedWorkspaces.map((ws) => {
              const metrics = deriveWorkspaceMetrics(getLiveScanForWorkspace(ws));
              return (
                <WorkspaceCard
                  key={ws.id}
                  workspace={ws}
                  isSelected={ws.id === selectedWorkspaceId}
                  onClick={() => setSelectedWorkspaceId(ws.id)}
                  {...metrics}
                />
              );
            })}

            {filteredAndSortedWorkspaces.length === 0 && (
              <div className="text-center py-12 text-gray-500">
                <span className="material-icons-round text-4xl mb-2 opacity-50">search_off</span>
                <p className="text-sm">No workspaces found</p>
              </div>
            )}
          </div>
        </aside>

        {/* Right Column: Workspace Detail */}
        {selectedWorkspace && (
          <WorkspaceDetailPanel
            workspace={selectedWorkspace}
            liveScan={getLiveScanForWorkspace(selectedWorkspace)}
            onOpenWorkspace={() => onSelectWorkspace(selectedWorkspace)}
          />
        )}
      </main>
    </div>
  );
}
