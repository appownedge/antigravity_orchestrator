import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Search, Plus, ChevronRight, Map, RefreshCw, MoreVertical, X, Send, Sparkles, Minus, Rocket, Bot } from 'lucide-react';
import type { GraphData, GraphNode, MissionBrief } from '../../api/controlTowerApi';
import { syncKnowledge, generateMission, sendMissionToAntigravity, createNode, getSyncPipelineStatus } from '../../api/controlTowerApi';
import type { PipelineStatus } from '../../api/controlTowerApi';
import { filterGraphForWorkspace } from '../project/graphFilters';

interface MindmapNode {
    id: string;
    type: 'root' | 'feature' | 'bug' | 'database';
    label: string;
    status: 'complete' | 'in-progress' | 'bug' | 'failing';
    owner?: string;
    version?: string;
    description?: string;
    position: { x: number; y: number };
}

const statusColors: Record<string, { border: string; glow: string; dot: string }> = {
    complete: { border: '#22c55e', glow: '0 0 15px rgba(34,197,94,0.3)', dot: 'bg-[#22c55e]' },
    'in-progress': { border: '#3b82f6', glow: '0 0 15px rgba(59,130,246,0.3)', dot: 'bg-[#3b82f6]' },
    bug: { border: '#f97316', glow: '0 0 20px rgba(249,115,22,0.3)', dot: 'bg-[#f97316]' },
    failing: { border: '#ef4444', glow: '0 0 15px rgba(239,68,68,0.3)', dot: 'bg-[#ef4444]' }
};

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;

// Layout constants for hierarchical tree
const WORKSPACE_Y = 100;
const FEATURE_Y = 350;
const IDEATION_Y = 600;
const HORIZONTAL_SPACING = 280;
const CANVAS_CENTER_X = 600;

export function WorkspaceMindmapScreen(props: {
    graph: GraphData;
    workspaceNode: GraphNode;
    onBack: () => void;
    onRefresh?: () => Promise<void>;
}) {
    const { workspaceNode, onBack, graph, onRefresh } = props;

    // Filter graph to only show nodes related to this workspace
    const filteredGraph = useMemo(() =>
        filterGraphForWorkspace(graph, workspaceNode.id),
        [graph, workspaceNode.id]
    );

    const nodes: MindmapNode[] = useMemo(() => {
        const nodeList: MindmapNode[] = [];

        // Separate nodes by type
        const workspace = filteredGraph.nodes.find(n => n.type === 'workspace');
        const features = filteredGraph.nodes.filter(n => n.type === 'feature');
        const ideations = filteredGraph.nodes.filter(n => n.type === 'ideation');

        // Position workspace at top center
        if (workspace) {
            const status = workspace.data.lane === 'red' ? 'failing' :
                workspace.data.lane === 'amber' ? 'bug' :
                    workspace.data.lane === 'green' ? 'complete' : 'in-progress';
            nodeList.push({
                id: workspace.id,
                label: workspace.data.label,
                type: 'root',
                status,
                version: workspace.data.contractVersion || 'v1.0',
                description: 'Workspace',
                position: { x: CANVAS_CENTER_X, y: WORKSPACE_Y }
            });
        }

        // Position features in a horizontal row
        const featureStartX = CANVAS_CENTER_X - ((features.length - 1) * HORIZONTAL_SPACING) / 2;
        features.forEach((n, i) => {
            const status = n.data.lane === 'red' ? 'failing' :
                n.data.lane === 'amber' ? 'bug' :
                    n.data.lane === 'green' ? 'complete' : 'in-progress';
            nodeList.push({
                id: n.id,
                label: n.data.label,
                type: 'feature',
                status,
                owner: 'Agent',
                description: 'Feature',
                position: { x: featureStartX + (i * HORIZONTAL_SPACING), y: FEATURE_Y }
            });
        });

        // Position ideations below their linked features
        ideations.forEach((n) => {
            // Find which feature this ideation is linked to
            const linkedEdge = filteredGraph.edges.find(e =>
                e.source === n.id && e.type === 'implements'
            );
            const featureIndex = features.findIndex(f => f.id === linkedEdge?.target);

            const xPos = featureIndex >= 0
                ? featureStartX + (featureIndex * HORIZONTAL_SPACING)
                : CANVAS_CENTER_X;

            nodeList.push({
                id: n.id,
                label: n.data.label,
                type: 'database', // Using database style for ideations
                status: n.data.locked ? 'failing' : 'in-progress',
                description: n.data.status || 'Ideation',
                position: { x: xPos, y: IDEATION_Y }
            });
        });

        return nodeList;
    }, [filteredGraph, workspaceNode.id]);

    const [selectedNode, setSelectedNode] = useState<MindmapNode | null>(nodes[0] || null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSyncing, setIsSyncing] = useState(false);
    const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus | null>(null);
    const [showPipeline, setShowPipeline] = useState(false);
    const pipelineIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Cleanup pipeline polling on unmount
    useEffect(() => {
        return () => {
            if (pipelineIntervalRef.current) clearInterval(pipelineIntervalRef.current);
        };
    }, []);

    const handleSync = async () => {
        setIsSyncing(true);
        setShowPipeline(true);
        setPipelineStatus(null);
        try {
            const vaultId = workspaceNode.data.vaultId || workspaceNode.id.replace('ws-', '');
            const syncOptions = {
                vaultId,
                workspaceName: workspaceNode.data.label,
                usePipeline: true,
            };

            console.log('Workspace node:', workspaceNode);
            console.log('Sync options being sent:', syncOptions);

            const result = await syncKnowledge(syncOptions);

            console.log('Sync result:', result);

            if (result.pipelineId) {
                // Poll for pipeline progress
                const pollId = result.pipelineId;
                pipelineIntervalRef.current = setInterval(async () => {
                    try {
                        const status = await getSyncPipelineStatus(pollId);
                        console.log('Pipeline status:', status);
                        setPipelineStatus(status);

                        if (status.status === 'done' || status.status === 'error') {
                            if (pipelineIntervalRef.current) {
                                clearInterval(pipelineIntervalRef.current);
                                pipelineIntervalRef.current = null;
                            }
                            setIsSyncing(false);
                            if (status.status === 'done' && onRefresh) {
                                await onRefresh();
                            }
                        }
                    } catch (err) {
                        console.error('Pipeline poll error:', err);
                        // Show error in UI
                        setPipelineStatus({
                            id: pollId,
                            vaultId: workspaceNode.id,
                            status: 'error',
                            startedAt: new Date().toISOString(),
                            completedAt: new Date().toISOString(),
                            currentAgent: null,
                            agents: [],
                            error: err instanceof Error ? err.message : String(err),
                        });
                        if (pipelineIntervalRef.current) {
                            clearInterval(pipelineIntervalRef.current);
                            pipelineIntervalRef.current = null;
                        }
                        setIsSyncing(false);
                    }
                }, 2000);
            } else {
                // Legacy sync completed immediately
                if (onRefresh) await onRefresh();
                setIsSyncing(false);
            }
        } catch (error) {
            console.error('Failed to sync:', error);
            // Show error in the pipeline UI
            setPipelineStatus({
                id: 'error',
                vaultId: workspaceNode.id,
                status: 'error',
                startedAt: new Date().toISOString(),
                completedAt: new Date().toISOString(),
                currentAgent: null,
                agents: [],
                error: error instanceof Error ? error.message : String(error),
            });
            setIsSyncing(false);
        }
    };


    // Antigravity Mission State
    const [missionTask, setMissionTask] = useState('');
    const [isGeneratingMission, setIsGeneratingMission] = useState(false);
    const [isSendingToAntigravity, setIsSendingToAntigravity] = useState(false);
    const [generatedBrief, setGeneratedBrief] = useState<MissionBrief | null>(null);
    const [antigravitySuccess, setAntigravitySuccess] = useState<string | null>(null);
    const [missionError, setMissionError] = useState<string | null>(null);

    const handleGenerateMission = async () => {
        if (!missionTask.trim()) return;

        // Check for node creation commands 
        const lowerTask = missionTask.toLowerCase().trim();

        if (lowerTask.startsWith('add feature:') || lowerTask.startsWith('feature:')) {
            const name = lowerTask.replace(/^(add )?feature:\s*/, '');
            if (name) {
                try {
                    setIsGeneratingMission(true);
                    await createNode('feature', {
                        name,
                        description: 'Created via Vibe AI chat',
                        vaultId: workspaceNode.data.vaultId
                    });
                    setMissionTask('');
                    if (onRefresh) await onRefresh();
                    setAntigravitySuccess('Feature node created successfully!');
                    setTimeout(() => setAntigravitySuccess(null), 3000);
                } catch (err) {
                    setMissionError(err instanceof Error ? err.message : 'Failed to create feature');
                } finally {
                    setIsGeneratingMission(false);
                }
                return;
            }
        }

        if (lowerTask.startsWith('add idea:') || lowerTask.startsWith('idea:')) {
            const name = lowerTask.replace(/^(add )?idea:\s*/, '');
            if (name) {
                try {
                    setIsGeneratingMission(true);
                    await createNode('ideation', {
                        name,
                        description: 'Created via Vibe AI chat',
                        vaultId: workspaceNode.data.vaultId
                    });
                    setMissionTask('');
                    if (onRefresh) await onRefresh();
                    setAntigravitySuccess('Ideation node created successfully!');
                    setTimeout(() => setAntigravitySuccess(null), 3000);
                } catch (err) {
                    setMissionError(err instanceof Error ? err.message : 'Failed to create idea');
                } finally {
                    setIsGeneratingMission(false);
                }
                return;
            }
        }

        setIsGeneratingMission(true);
        setIsGeneratingMission(true);
        setMissionError(null);
        setAntigravitySuccess(null);

        try {
            const brief = await generateMission({
                workspace: workspaceNode.data.label,
                title: missionTask,
                description: missionTask,
                complexity: 'low',
                risk: 'low',
                scopePaths: []
            });
            setGeneratedBrief(brief);
        } catch (err) {
            setMissionError(err instanceof Error ? err.message : 'Failed to generate mission');
        } finally {
            setIsGeneratingMission(false);
        }
    };

    const handleSendToAntigravity = async () => {
        if (!generatedBrief) return;

        setIsSendingToAntigravity(true);
        setMissionError(null);
        setAntigravitySuccess(null);

        try {
            const vaultId = workspaceNode.data.vaultId || workspaceNode.data.label || '';
            const result = await sendMissionToAntigravity(vaultId, generatedBrief);
            setAntigravitySuccess(result.filePath);
            setGeneratedBrief(null);
            setMissionTask('');
        } catch (err) {
            setMissionError(err instanceof Error ? err.message : 'Failed to send mission');
        } finally {
            setIsSendingToAntigravity(false);
        }
    };

    // Pan and zoom state
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const canvasRef = useRef<HTMLDivElement>(null);

    // native wheel listener to prevent browser zoom
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const handleNativeWheel = (e: WheelEvent) => {
            e.preventDefault();
            const delta = -e.deltaY * 0.0015; // slightly faster/smoother multiplier
            setZoom(prev => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + delta)));
        };

        canvas.addEventListener('wheel', handleNativeWheel, { passive: false });
        return () => canvas.removeEventListener('wheel', handleNativeWheel);
    }, []);

    // Zoom functions
    const handleZoomIn = useCallback(() => {
        setZoom(prev => Math.min(prev + ZOOM_STEP, MAX_ZOOM));
    }, []);

    const handleZoomOut = useCallback(() => {
        setZoom(prev => Math.max(prev - ZOOM_STEP, MIN_ZOOM));
    }, []);

    const handleResetView = useCallback(() => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    }, []);

    // Pan functions
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        // Only start dragging if clicking on the canvas background (not on nodes)
        if ((e.target as HTMLElement).closest('.mindmap-node')) return;

        setIsDragging(true);
        setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }, [pan]);

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (!isDragging) return;

        setPan({
            x: e.clientX - dragStart.x,
            y: e.clientY - dragStart.y
        });
    }, [isDragging, dragStart]);

    const handleMouseUp = useCallback(() => {
        setIsDragging(false);
    }, []);

    const handleMouseLeave = useCallback(() => {
        setIsDragging(false);
    }, []);

    return (
        <div className="h-screen w-screen bg-black text-gray-300 flex overflow-hidden">
            {/* Sidebar */}
            <aside className="w-72 bg-black border-r border-[#2a2a2a] flex flex-col z-20 shadow-2xl">
                <div className="p-5 border-b border-[#2a2a2a] flex items-center gap-3">
                    <div className="w-8 h-8 rounded bg-[#d4af35] flex items-center justify-center text-black font-bold shadow-[0_0_15px_rgba(212,175,53,0.3)]">
                        <span className="material-icons text-lg">hub</span>
                    </div>
                    <h1 className="font-bold text-white text-lg tracking-tight">VibeCoder</h1>
                </div>

                <div className="p-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 text-gray-500" size={14} />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-[#121212] border border-[#2a2a2a] rounded-lg py-2 pl-9 pr-3 text-sm text-white focus:ring-1 focus:ring-[#d4af35] focus:border-[#d4af35] placeholder-gray-600 outline-none transition-all"
                            placeholder="Find workspace..."
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto px-3 space-y-1">
                    <div className="px-3 py-2 text-xs font-medium text-gray-500 uppercase tracking-wider">Recent</div>

                    <button className="w-full text-left p-3 rounded-lg bg-[#121212] border border-[#d4af35]/30 relative group shadow-[0_0_20px_rgba(212,175,53,0.5)] transition-all">
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#d4af35] rounded-l-lg"></div>
                        <div className="flex justify-between items-start mb-1">
                            <h3 className="text-white font-medium text-sm group-hover:text-[#d4af35] transition-colors">
                                {workspaceNode.data.label}
                            </h3>
                            <span className="h-2 w-2 rounded-full bg-[#d4af35] animate-pulse"></span>
                        </div>
                        <div className="flex justify-between items-center mt-2">
                            <span className="text-xs text-gray-500">Edited 2m ago</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-900/30 text-blue-400 border border-blue-800/50">
                                In Progress
                            </span>
                        </div>
                    </button>

                    <button className="w-full text-left p-3 rounded-lg hover:bg-[#121212] border border-transparent hover:border-[#2a2a2a] transition-all group">
                        <div className="flex justify-between items-start mb-1">
                            <h3 className="text-gray-300 font-medium text-sm group-hover:text-white">Legacy API Gateway</h3>
                        </div>
                        <div className="flex justify-between items-center mt-2">
                            <span className="text-xs text-gray-600">Edited 5h ago</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-900/30 text-red-400 border border-red-800/50">
                                Needs Fix
                            </span>
                        </div>
                    </button>

                    <button className="w-full text-left p-3 rounded-lg hover:bg-[#121212] border border-transparent hover:border-[#2a2a2a] transition-all group">
                        <div className="flex justify-between items-start mb-1">
                            <h3 className="text-gray-300 font-medium text-sm group-hover:text-white">Marketing Landing</h3>
                        </div>
                        <div className="flex justify-between items-center mt-2">
                            <span className="text-xs text-gray-600">Edited 1d ago</span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-900/30 text-green-400 border border-green-800/50">
                                Built
                            </span>
                        </div>
                    </button>
                </div>

                <div className="p-4 border-t border-[#2a2a2a]">
                    <button className="flex items-center justify-center w-full gap-2 py-2.5 rounded-lg border border-[#2a2a2a] hover:bg-[#121212] text-sm text-gray-300 transition-colors">
                        <Plus size={16} />
                        New Workspace
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col relative bg-black">
                {/* Header */}
                <header className="h-16 border-b border-[#2a2a2a] bg-black/80 backdrop-blur-md flex items-center justify-between px-6 z-10">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center text-sm text-gray-500">
                            <button onClick={onBack} className="hover:text-white cursor-pointer transition-colors">
                                Workspaces
                            </button>
                            <ChevronRight size={16} className="mx-1" />
                            <span className="text-white font-medium">{workspaceNode.data.label}</span>
                        </div>
                        <div className="h-4 w-px bg-[#2a2a2a]"></div>
                        <div className="flex items-center gap-2">
                            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#121212] border border-[#2a2a2a] text-xs text-gray-300 hover:text-white hover:border-gray-600 transition-colors">
                                <span>Status: All</span>
                                <MoreVertical size={12} />
                            </button>
                            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#121212] border border-[#2a2a2a] text-xs text-gray-300 hover:text-white hover:border-gray-600 transition-colors">
                                <span>Agent: Neo</span>
                                <MoreVertical size={12} />
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <button className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-gray-300 border border-[#2a2a2a] hover:bg-[#121212] transition-all">
                            <Map size={18} />
                            Export Map
                        </button>
                        <button
                            onClick={handleSync}
                            disabled={isSyncing}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium ${isSyncing ? 'bg-gray-700 text-gray-400' : 'bg-[#d4af35] text-black hover:bg-[#b8962a]'} shadow-[0_0_15px_rgba(212,175,53,0.3)] transition-all`}
                        >
                            <RefreshCw size={18} className={isSyncing ? 'animate-spin' : ''} />
                            {isSyncing ? 'Pipeline Running...' : 'Sync Docs'}
                        </button>
                    </div>

                    {/* Pipeline Progress Overlay */}
                    {showPipeline && (
                        <div className="absolute top-16 right-4 z-50 w-80 bg-[#0a0a0a] border border-[#2a2a2a] rounded-xl shadow-2xl overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a2a2a]">
                                <span className="text-sm font-semibold text-white flex items-center gap-2">
                                    <Sparkles size={16} className="text-[#d4af35]" />
                                    Knowledge Pipeline
                                </span>
                                {pipelineStatus?.status !== 'running' && (
                                    <button onClick={() => setShowPipeline(false)} className="text-gray-500 hover:text-white">
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                            <div className="p-3 space-y-1">
                                {pipelineStatus?.agents.map((agent) => (
                                    <div key={agent.id} className="flex items-center gap-3 py-1.5 px-2 rounded-lg hover:bg-[#111]">
                                        <span className="text-base w-6 text-center">{agent.icon}</span>
                                        <span className="text-sm text-gray-300 flex-1">{agent.name}</span>
                                        <span className="text-xs">
                                            {agent.status === 'pending' && <span className="text-gray-600">⏳</span>}
                                            {agent.status === 'running' && <span className="text-[#d4af35] animate-pulse">⚡</span>}
                                            {agent.status === 'done' && <span className="text-green-400">✅</span>}
                                            {agent.status === 'error' && <span className="text-red-400">❌</span>}
                                        </span>
                                    </div>
                                )) || (
                                        <div className="flex items-center justify-center py-4">
                                            <RefreshCw size={20} className="animate-spin text-[#d4af35]" />
                                            <span className="ml-2 text-sm text-gray-400">Starting pipeline...</span>
                                        </div>
                                    )}
                            </div>
                            {pipelineStatus?.status === 'done' && (
                                <div className="px-4 py-2.5 border-t border-[#2a2a2a] bg-green-500/10">
                                    <span className="text-xs text-green-400 font-medium">✨ Pipeline complete — knowledge updated!</span>
                                </div>
                            )}
                            {pipelineStatus?.status === 'error' && (
                                <div className="px-4 py-2.5 border-t border-[#2a2a2a] bg-red-500/10">
                                    <span className="text-xs text-red-400 font-medium">Pipeline error: {pipelineStatus.error}</span>
                                </div>
                            )}
                        </div>
                    )}
                </header>

                {/* Canvas */}
                <div
                    ref={canvasRef}
                    className={`flex-1 relative overflow-hidden bg-black ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseLeave}
                >
                    {/* Grid Background */}
                    <div
                        className="absolute inset-0 opacity-20 pointer-events-none"
                        style={{
                            backgroundSize: '40px 40px',
                            backgroundImage: 'linear-gradient(to right, #2a2a2a 1px, transparent 1px), linear-gradient(to bottom, #2a2a2a 1px, transparent 1px)',
                            maskImage: 'radial-gradient(circle at center, black 60%, transparent 100%)',
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                            transformOrigin: 'center'
                        }}
                    />

                    {/* SVG Connectors */}
                    <svg
                        className="absolute inset-0 w-full h-full pointer-events-none z-0"
                        style={{
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                            transformOrigin: 'center'
                        }}
                    >
                        <defs>
                            <marker id="arrowhead-sync" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                                <polygon points="0 0, 10 3.5, 0 7" fill="#d4af35" />
                            </marker>
                            <marker id="arrowhead-implements" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                                <polygon points="0 0, 10 3.5, 0 7" fill="#3b82f6" />
                            </marker>
                            <marker id="arrowhead-depends" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                                <polygon points="0 0, 10 3.5, 0 7" fill="#8b5cf6" />
                            </marker>

                            <linearGradient id="syncGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" style={{ stopColor: '#d4af35', stopOpacity: 1 }} />
                                <stop offset="50%" style={{ stopColor: '#ffd700', stopOpacity: 1 }} />
                                <stop offset="100%" style={{ stopColor: '#d4af35', stopOpacity: 1 }} />
                            </linearGradient>
                            <linearGradient id="implementsGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" style={{ stopColor: '#3b82f6', stopOpacity: 1 }} />
                                <stop offset="50%" style={{ stopColor: '#60a5fa', stopOpacity: 1 }} />
                                <stop offset="100%" style={{ stopColor: '#3b82f6', stopOpacity: 1 }} />
                            </linearGradient>
                            <linearGradient id="dependsGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" style={{ stopColor: '#8b5cf6', stopOpacity: 1 }} />
                                <stop offset="50%" style={{ stopColor: '#a78bfa', stopOpacity: 1 }} />
                                <stop offset="100%" style={{ stopColor: '#8b5cf6', stopOpacity: 1 }} />
                            </linearGradient>
                        </defs>
                        {/* Draw edges dynamically */}
                        {filteredGraph.edges.map((edge) => {
                            const sourceNode = nodes.find(n => n.id === edge.source);
                            const targetNode = nodes.find(n => n.id === edge.target);

                            if (!sourceNode || !targetNode) return null;

                            const x1 = sourceNode.position.x;
                            const y1 = sourceNode.position.y;
                            const x2 = targetNode.position.x;
                            const y2 = targetNode.position.y;

                            // Calculate control points for bezier curve
                            const midY = (y1 + y2) / 2;
                            const curvePath = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;

                            // Different styles for different edge types
                            const edgeStyle = {
                                sync: {
                                    stroke: 'url(#syncGradient)',
                                    strokeWidth: 3,
                                    strokeDasharray: '10,5',
                                    markerEnd: 'url(#arrowhead-sync)',
                                    animation: 'dash 30s linear infinite'
                                },
                                implements: {
                                    stroke: 'url(#implementsGradient)',
                                    strokeWidth: 3,
                                    strokeDasharray: 'none',
                                    markerEnd: 'url(#arrowhead-implements)',
                                    animation: 'none'
                                },
                                depends_on: {
                                    stroke: 'url(#dependsGradient)',
                                    strokeWidth: 3,
                                    strokeDasharray: '8,4',
                                    markerEnd: 'url(#arrowhead-depends)',
                                    animation: 'dash 40s linear infinite'
                                }
                            }[edge.type] || { stroke: '#666', strokeWidth: 2, strokeDasharray: 'none' };

                            return (
                                <path
                                    key={edge.id}
                                    d={curvePath}
                                    fill="none"
                                    stroke={edgeStyle.stroke}
                                    strokeWidth={edgeStyle.strokeWidth}
                                    strokeDasharray={edgeStyle.strokeDasharray}
                                    markerEnd={edgeStyle.markerEnd}
                                    className={edgeStyle.animation !== 'none' ? 'animate-[dash_20s_linear_infinite]' : ''}
                                    opacity={1.0}
                                />
                            );
                        })}
                    </svg>

                    {/* Nodes */}
                    <div
                        className="absolute top-1/2 left-1/2 w-[1200px] h-[800px]"
                        style={{
                            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
                            transformOrigin: 'center'
                        }}
                    >
                        {nodes.map((node) => (
                            <div
                                key={node.id}
                                className="mindmap-node absolute z-10 cursor-pointer transition-all hover:scale-105"
                                style={{
                                    left: `${node.position.x}px`,
                                    top: `${node.position.y}px`,
                                    transform: 'translate(-50%, -50%)'
                                }}
                                onClick={() => setSelectedNode(node)}
                            >
                                {node.type === 'root' ? (
                                    <div
                                        className="w-48 bg-[#121212] p-4 rounded-xl shadow-2xl flex flex-col items-center gap-2 group transition-all"
                                        style={{
                                            border: `1px solid ${statusColors[node.status].border}`,
                                            boxShadow: statusColors[node.status].glow
                                        }}
                                    >
                                        <div className="p-2 bg-black rounded-lg border border-[#2a2a2a]">
                                            <span className="material-icons text-[#3b82f6]">dns</span>
                                        </div>
                                        <div className="text-center">
                                            <h3 className="text-white font-semibold text-sm">{node.label}</h3>
                                            <p className="text-xs text-gray-500">{node.version}</p>
                                        </div>
                                        <div className="absolute -bottom-3 px-2 py-0.5 bg-gray-800 text-[10px] text-gray-300 rounded-full border border-gray-700">
                                            Root
                                        </div>
                                    </div>
                                ) : node.type === 'bug' ? (
                                    <div
                                        className="relative w-64 bg-black p-4 rounded-xl flex flex-col gap-3 ring-1"
                                        style={{
                                            border: `1px solid ${statusColors[node.status].border}`,
                                            boxShadow: statusColors[node.status].glow,
                                            ringColor: `${statusColors[node.status].border}33`
                                        }}
                                    >
                                        <div className="absolute -top-2 -right-2 w-5 h-5 bg-[#f97316]/80 rounded-full flex items-center justify-center border border-[#f97316] animate-pulse z-20">
                                            <span className="material-icons text-white text-xs">bug_report</span>
                                        </div>
                                        <div className="flex items-center justify-between border-b border-[#f97316]/20 pb-2">
                                            <h4 className="text-white text-sm font-semibold">{node.label}</h4>
                                            <span className="text-[10px] px-2 py-0.5 rounded bg-[#f97316]/20 text-[#f97316] border border-[#f97316]/30">
                                                {node.description}
                                            </span>
                                        </div>
                                        <div className="space-y-2">
                                            <div className="flex justify-between text-xs">
                                                <span className="text-gray-500">Owner</span>
                                                <div className="flex items-center gap-1 text-gray-300">
                                                    <div className="w-4 h-4 rounded-full bg-[#d4af35] flex items-center justify-center text-[8px] text-black font-bold">
                                                        N
                                                    </div>
                                                    <span>{node.owner}</span>
                                                </div>
                                            </div>
                                            <div className="flex justify-between text-xs">
                                                <span className="text-gray-500">Status</span>
                                                <span className="text-[#f97316]">Bug Fix</span>
                                            </div>
                                        </div>
                                    </div>
                                ) : node.type === 'database' ? (
                                    <div
                                        className="w-56 bg-[#121212] p-3 rounded-lg flex items-center gap-3 transition-all"
                                        style={{
                                            border: `1px solid ${statusColors[node.status].border}`,
                                            boxShadow: statusColors[node.status].glow
                                        }}
                                    >
                                        <span className="material-icons text-[#ef4444]">storage</span>
                                        <div>
                                            <h4 className="text-gray-300 text-sm font-medium">{node.label}</h4>
                                            <p className="text-[10px] text-red-400">{node.description}</p>
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        className="w-56 bg-[#121212] p-3 rounded-lg shadow-xl flex items-start gap-3 transition-all"
                                        style={{
                                            border: `1px solid ${statusColors[node.status].border}`,
                                            boxShadow: statusColors[node.status].glow
                                        }}
                                    >
                                        <div className="flex-shrink-0 mt-1">
                                            <div className={`w-2 h-2 rounded-full ${statusColors[node.status].dot} shadow-[0_0_8px_rgba(34,197,94,0.6)]`}></div>
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex justify-between items-start">
                                                <h4 className="text-gray-200 text-sm font-medium">{node.label}</h4>
                                                <span className="material-icons text-gray-600 text-xs" title="Low Risk">shield</span>
                                            </div>
                                            {node.owner && (
                                                <div className="flex items-center gap-2 mt-2">
                                                    <div className="w-5 h-5 rounded-full bg-indigo-900 flex items-center justify-center text-[10px] text-indigo-200 border border-indigo-700">
                                                        AS
                                                    </div>
                                                    <span className="text-[10px] text-gray-500">{node.owner}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    {/* Legend */}
                    <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 z-20">
                        <div className="bg-[#121212]/90 backdrop-blur-sm border border-[#2a2a2a] rounded-full px-5 py-2 flex items-center gap-6 shadow-2xl">
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] shadow-[0_0_6px_rgba(34,197,94,0.6)]"></span>
                                <span className="text-xs text-gray-300 font-medium">Complete</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6] shadow-[0_0_6px_rgba(59,130,246,0.6)]"></span>
                                <span className="text-xs text-gray-300 font-medium">In Progress</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#f97316] shadow-[0_0_6px_rgba(249,115,22,0.6)]"></span>
                                <span className="text-xs text-gray-300 font-medium">Bug</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444] shadow-[0_0_6px_rgba(239,68,68,0.6)]"></span>
                                <span className="text-xs text-gray-300 font-medium">Failing</span>
                            </div>
                        </div>
                    </div>

                    {/* Zoom Controls */}
                    <div className="absolute bottom-6 left-6 flex flex-col gap-2 z-20">
                        <div className="bg-[#121212] border border-[#2a2a2a] rounded-lg flex flex-col overflow-hidden shadow-lg">
                            <button
                                onClick={handleZoomIn}
                                className="p-2 hover:bg-white/5 text-gray-400 hover:text-white transition-colors border-b border-white/5"
                                title="Zoom In"
                            >
                                <Plus size={18} />
                            </button>
                            <button
                                onClick={handleZoomOut}
                                className="p-2 hover:bg-white/5 text-gray-400 hover:text-white transition-colors border-b border-white/5"
                                title="Zoom Out"
                            >
                                <Minus size={18} />
                            </button>
                            <button
                                onClick={handleResetView}
                                className="p-2 hover:bg-white/5 text-gray-400 hover:text-white transition-colors"
                                title="Reset View"
                            >
                                <span className="material-icons text-lg">center_focus_strong</span>
                            </button>
                        </div>
                        {/* Zoom indicator */}
                        <div className="bg-[#121212] border border-[#2a2a2a] rounded-lg px-3 py-1.5 text-xs text-gray-400 text-center">
                            {Math.round(zoom * 100)}%
                        </div>
                    </div>

                    {/* Minimap */}
                    <div className="absolute bottom-6 right-[420px] w-48 h-32 bg-[#121212]/90 border border-[#2a2a2a] rounded-lg shadow-2xl p-2 hidden xl:block">
                        <div className="w-full h-full bg-black/50 rounded relative overflow-hidden">
                            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-gray-500"></div>
                            <div className="absolute top-[30%] right-[30%] w-3 h-3 rounded-full bg-[#d4af35]"></div>
                            <div className="absolute top-[30%] left-[30%] w-3 h-3 rounded-full bg-gray-500"></div>
                            <div className="absolute top-[20%] right-[20%] w-8 h-6 border border-[#f97316] rounded-sm shadow-[0_0_10px_rgba(249,115,22,0.5)]"></div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Right Panel */}
            {selectedNode && (
                <aside className="w-[400px] bg-[#121212] border-l border-[#2a2a2a] flex flex-col z-20 shadow-2xl relative">
                    <div className="px-6 py-5 border-b border-[#2a2a2a] bg-[#121212]">
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <span className={`w-2 h-2 ${statusColors[selectedNode.status].dot} rounded-full shadow-[0_0_15px_rgba(249,115,22,0.3)]`}></span>
                                    <span className="text-xs font-mono text-[#f97316]">ID: PG-402</span>
                                </div>
                                <h2 className="text-xl font-bold text-white tracking-tight">{selectedNode.label}</h2>
                            </div>
                            <button
                                onClick={() => setSelectedNode(null)}
                                className="text-gray-500 hover:text-white transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="flex gap-6 mt-4 text-sm border-b border-white/5">
                            <button className="pb-2 border-b-2 border-[#d4af35] text-white font-medium">Overview</button>
                            <button className="pb-2 border-b-2 border-transparent text-gray-500 hover:text-gray-300 transition-colors">Technical</button>
                            <button className="pb-2 border-b-2 border-transparent text-gray-500 hover:text-gray-300 transition-colors">History</button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        <section>
                            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <span className="material-icons text-sm">assignment</span> Scope
                            </h3>
                            <div className="bg-black/40 border border-[#2a2a2a] rounded-lg p-3 text-sm text-gray-300 leading-relaxed">
                                Integrate Stripe API v3 for subscription billing. Must handle webhooks for failed payments and successful renewals.
                            </div>
                        </section>

                        <section>
                            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <span className="material-icons text-sm">playlist_add_check</span> Acceptance Criteria
                            </h3>
                            <div className="space-y-2">
                                <label className="flex items-start gap-3 p-2 rounded hover:bg-white/5 cursor-pointer group transition-colors">
                                    <input type="checkbox" checked className="mt-1 w-4 h-4 rounded bg-black border-gray-600 text-[#d4af35] focus:ring-[#d4af35] focus:ring-offset-0" readOnly />
                                    <span className="text-sm text-gray-400 line-through group-hover:text-gray-300">Basic API connection established</span>
                                </label>
                                <label className="flex items-start gap-3 p-2 rounded hover:bg-white/5 cursor-pointer group transition-colors">
                                    <input type="checkbox" className="mt-1 w-4 h-4 rounded bg-black border-gray-600 text-[#d4af35] focus:ring-[#d4af35] focus:ring-offset-0" />
                                    <span className="text-sm text-gray-300 group-hover:text-white">Webhook endpoint validation</span>
                                </label>
                                <label className="flex items-start gap-3 p-2 rounded hover:bg-white/5 cursor-pointer group transition-colors">
                                    <input type="checkbox" className="mt-1 w-4 h-4 rounded bg-black border-gray-600 text-[#d4af35] focus:ring-[#d4af35] focus:ring-offset-0" />
                                    <span className="text-sm text-gray-300 group-hover:text-white">Retry logic for 5xx errors</span>
                                </label>
                            </div>
                        </section>

                        <section className="grid grid-cols-2 gap-3">
                            <div className="bg-black/40 border border-[#2a2a2a] rounded-lg p-3">
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="text-xs text-gray-500">Quality</h4>
                                    <span className="w-2 h-2 bg-[#f97316] rounded-full"></span>
                                </div>
                                <div className="text-sm font-medium text-white mb-1">Tests: 12/15 Pass</div>
                                <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden">
                                    <div className="bg-[#f97316] h-full w-[80%]"></div>
                                </div>
                            </div>
                            <div className="bg-black/40 border border-[#2a2a2a] rounded-lg p-3 relative overflow-hidden">
                                <div className="absolute -right-3 -top-3 w-8 h-8 bg-[#f97316]/20 rounded-full blur-lg"></div>
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="text-xs text-gray-500">Security</h4>
                                    <span className="material-icons text-xs text-red-400">shield</span>
                                </div>
                                <div className="text-sm font-medium text-red-300">High Risk</div>
                                <div className="text-[10px] text-gray-500 mt-1">PCI compliance check needed</div>
                            </div>
                        </section>

                        <section>
                            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Assignee</h3>
                            <div className="relative">
                                <button className="w-full flex items-center justify-between bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-white hover:border-[#d4af35]/50 transition-colors">
                                    <div className="flex items-center gap-2">
                                        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold">
                                            N
                                        </div>
                                        <span>Agent Neo</span>
                                    </div>
                                    <MoreVertical size={16} className="text-gray-500" />
                                </button>
                            </div>
                        </section>
                    </div>

                    <div className="p-6 border-t border-[#2a2a2a] bg-[#121212]/95 backdrop-blur space-y-4">
                        {/* Header */}
                        <div className="flex items-center gap-2">
                            <Bot className="text-purple-400" size={16} />
                            <span className="text-xs font-bold text-purple-400 uppercase tracking-wide">Antigravity Agent</span>
                        </div>

                        {/* Success Message */}
                        {antigravitySuccess && (
                            <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-3 flex items-start gap-2">
                                <span className="text-purple-400 text-sm">✓</span>
                                <div className="flex-1">
                                    <p className="text-xs text-purple-300 font-medium">Mission sent!</p>
                                    <p className="text-[10px] text-purple-400/80 mt-0.5 font-mono truncate">{antigravitySuccess}</p>
                                </div>
                                <button onClick={() => setAntigravitySuccess(null)} className="text-purple-400/50 hover:text-purple-400">
                                    <X size={14} />
                                </button>
                            </div>
                        )}

                        {/* Error Message */}
                        {missionError && (
                            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-start gap-2">
                                <span className="text-red-400 text-sm">⚠</span>
                                <div className="flex-1">
                                    <p className="text-xs text-red-300 font-medium">Error</p>
                                    <p className="text-[10px] text-red-400/80 mt-0.5">{missionError}</p>
                                </div>
                                <button onClick={() => setMissionError(null)} className="text-red-400/50 hover:text-red-400">
                                    <X size={14} />
                                </button>
                            </div>
                        )}

                        {/* Mission Brief Display (if generated) */}
                        {generatedBrief && (
                            <div className="bg-black/40 border border-purple-500/30 rounded-lg p-3 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-purple-300">Mission Ready</span>
                                    <button onClick={() => setGeneratedBrief(null)} className="text-gray-500 hover:text-gray-400">
                                        <X size={14} />
                                    </button>
                                </div>
                                <p className="text-xs text-gray-400">{generatedBrief.taskDescription}</p>
                                <div className="flex items-center gap-2 text-[10px] text-gray-500">
                                    <span>{generatedBrief.phases.length} phases</span>
                                    <span>•</span>
                                    <span>{generatedBrief.phases.reduce((sum, p) => sum + p.agents.length, 0)} agents</span>
                                </div>
                                <button
                                    onClick={handleSendToAntigravity}
                                    disabled={isSendingToAntigravity}
                                    className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold px-3 py-2 rounded text-xs shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2"
                                >
                                    {isSendingToAntigravity ? (
                                        <>
                                            <RefreshCw size={12} className="animate-spin" />
                                            <span>Sending...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Rocket size={12} />
                                            <span>Send to Antigravity</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        )}

                        {/* Mission Input (if no brief generated) */}
                        {!generatedBrief && (
                            <div className="space-y-2">
                                <div className="relative">
                                    <textarea
                                        value={missionTask}
                                        onChange={(e) => setMissionTask(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && e.metaKey) {
                                                handleGenerateMission();
                                            }
                                        }}
                                        className="w-full bg-black border border-[#2a2a2a] rounded-lg p-3 text-sm text-white placeholder-gray-600 focus:ring-1 focus:ring-purple-500 focus:border-purple-500 resize-none outline-none h-24"
                                        placeholder="Describe what needs to be done..."
                                    />
                                </div>
                                <button
                                    onClick={handleGenerateMission}
                                    disabled={isGeneratingMission || !missionTask.trim()}
                                    className="w-full bg-[#d4af35] hover:bg-yellow-500 disabled:opacity-50 disabled:cursor-not-allowed text-black font-semibold px-3 py-2 rounded text-xs shadow-glow transition-all flex items-center justify-center gap-2"
                                >
                                    {isGeneratingMission ? (
                                        <>
                                            <RefreshCw size={12} className="animate-spin" />
                                            <span>Generating...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles size={12} />
                                            <span>Generate Mission Brief</span>
                                        </>
                                    )}
                                </button>
                                <p className="text-[10px] text-gray-600 text-center">⌘ + Enter to generate</p>
                            </div>
                        )}
                    </div>
                </aside>
            )}

            <style>{`
        @keyframes dash {
          to {
            stroke-dashoffset: -1000;
          }
        }
        .material-icons {
          font-family: 'Material Icons';
          font-weight: normal;
          font-style: normal;
          font-size: 24px;
          line-height: 1;
          letter-spacing: normal;
          text-transform: none;
          display: inline-block;
          white-space: nowrap;
          word-wrap: normal;
          direction: ltr;
        }
      `}</style>
        </div>
    );
}
