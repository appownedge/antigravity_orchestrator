import { useEffect, useCallback, useState, useMemo } from 'react';
import ReactFlow, {
    Controls,
    Background,
    useNodesState,
    useEdgesState,
    addEdge,
    MarkerType,
} from 'reactflow';
import type { Node, Edge, Connection, ReactFlowInstance } from 'reactflow';
import 'reactflow/dist/style.css';
import { Search, X, Filter, RefreshCw } from 'lucide-react';

import { fetchGraph, syncKnowledge } from '../api/controlTowerApi';
import type { GraphData, GraphNode } from '../api/controlTowerApi';
import { useGraphStore } from '../store/graphStore';
import { WorkspaceNode } from './nodes/WorkspaceNode';
import { FeatureNode } from './nodes/FeatureNode';
import { IdeationNode } from './nodes/IdeationNode';

const nodeTypes = {
    workspace: WorkspaceNode,
    feature: FeatureNode,
    ideation: IdeationNode,
};

type LaneFilter = 'all' | 'green' | 'amber' | 'red';
type TypeFilter = 'all' | 'workspace' | 'feature' | 'ideation';

// Build a hierarchical layout: workspace → features → ideations
// Each node is positioned based on its depth and horizontal spread within its layer.
function computeHierarchicalPositions(
    nodes: GraphNode[],
    edges: Array<{ source: string; target: string }>
): Map<string, { x: number; y: number }> {
    const positions = new Map<string, { x: number; y: number }>();

    const workspaces = nodes.filter(n => n.type === 'workspace');
    const features = nodes.filter(n => n.type === 'feature');
    const ideations = nodes.filter(n => n.type === 'ideation');
    const contracts = nodes.filter(n => n.type === 'contract');

    const LAYER_GAP_Y = 200;
    const H_PADDING = 280;

    // Workspace layer
    workspaces.forEach((n, i) => {
        const totalWidth = (workspaces.length - 1) * H_PADDING;
        positions.set(n.id, { x: i * H_PADDING - totalWidth / 2, y: 0 });
    });

    // Feature layer — group under parent workspace
    const featuresByWorkspace = new Map<string, string[]>();
    edges.forEach(e => {
        const source = nodes.find(n => n.id === e.source);
        const target = nodes.find(n => n.id === e.target);
        if (source?.type === 'workspace' && target?.type === 'feature') {
            const list = featuresByWorkspace.get(source.id) || [];
            list.push(target.id);
            featuresByWorkspace.set(source.id, list);
        }
        if (target?.type === 'workspace' && source?.type === 'feature') {
            const list = featuresByWorkspace.get(target.id) || [];
            list.push(source.id);
            featuresByWorkspace.set(target.id, list);
        }
    });

    // Position features under their parent workspace
    let placedFeatures = new Set<string>();
    workspaces.forEach(ws => {
        const wsPos = positions.get(ws.id)!;
        const children = featuresByWorkspace.get(ws.id) || [];
        const spread = (children.length - 1) * 220;
        children.forEach((fid, i) => {
            if (!placedFeatures.has(fid)) {
                positions.set(fid, { x: wsPos.x + i * 220 - spread / 2, y: LAYER_GAP_Y });
                placedFeatures.add(fid);
            }
        });
    });
    // Orphan features
    features.filter(f => !placedFeatures.has(f.id)).forEach((f, i) => {
        positions.set(f.id, { x: i * 220, y: LAYER_GAP_Y });
    });

    // Ideation layer — group under parent feature
    const ideationsByFeature = new Map<string, string[]>();
    edges.forEach(e => {
        const source = nodes.find(n => n.id === e.source);
        const target = nodes.find(n => n.id === e.target);
        if (source?.type === 'feature' && target?.type === 'ideation') {
            const list = ideationsByFeature.get(source.id) || [];
            list.push(target.id);
            ideationsByFeature.set(source.id, list);
        }
        if (target?.type === 'feature' && source?.type === 'ideation') {
            const list = ideationsByFeature.get(target.id) || [];
            list.push(source.id);
            ideationsByFeature.set(target.id, list);
        }
    });

    let placedIdeations = new Set<string>();
    features.forEach(f => {
        const fPos = positions.get(f.id) || { x: 0, y: LAYER_GAP_Y };
        const children = ideationsByFeature.get(f.id) || [];
        const spread = (children.length - 1) * 180;
        children.forEach((iid, i) => {
            if (!placedIdeations.has(iid)) {
                positions.set(iid, { x: fPos.x + i * 180 - spread / 2, y: LAYER_GAP_Y * 2 });
                placedIdeations.add(iid);
            }
        });
    });
    ideations.filter(i => !placedIdeations.has(i.id)).forEach((n, i) => {
        positions.set(n.id, { x: i * 180, y: LAYER_GAP_Y * 2 });
    });

    // Contracts at bottom-right
    contracts.forEach((n, i) => {
        positions.set(n.id, { x: 600 + i * 200, y: LAYER_GAP_Y * 3 });
    });

    return positions;
}

export function GraphCanvas(props: {
    graphData?: GraphData;
    focusNodeId?: string;
    backgroundClassName?: string;
}) {
    const { graphData, focusNodeId, backgroundClassName } = props;
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);
    const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);
    const { setGraph, setSelectedNode } = useGraphStore();

    // Filter state
    const [laneFilter, setLaneFilter] = useState<LaneFilter>('all');
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);

    const handleSync = async () => {
        setIsSyncing(true);
        try {
            await syncKnowledge();
            await loadGraph();
        } catch (error) {
            console.error('Sync failed:', error);
        } finally {
            setIsSyncing(false);
        }
    };

    // Drill-down state
    const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
    const [rawData, setRawData] = useState<GraphData | null>(null);

    const onConnect = useCallback(
        (params: Connection) => setEdges((eds) => addEdge(params, eds)),
        [setEdges]
    );

    useEffect(() => {
        if (graphData) {
            setRawData(graphData);
            return;
        }
        loadGraph();
    }, [graphData]);

    useEffect(() => {
        if (rawData) hydrateGraph(rawData);
    }, [rawData, laneFilter, typeFilter, searchQuery, focusedNodeId]);

    async function loadGraph() {
        try {
            const data = await fetchGraph();
            setRawData(data);
        } catch (error) {
            console.error('Failed to load graph:', error);
        }
    }

    function getConnectedIds(nodeId: string, edgeList: Array<{ source: string; target: string }>): Set<string> {
        const connected = new Set<string>([nodeId]);
        edgeList.forEach(e => {
            if (e.source === nodeId) connected.add(e.target);
            if (e.target === nodeId) connected.add(e.source);
        });
        return connected;
    }

    function hydrateGraph(data: GraphData) {
        // Apply filters
        let filteredNodes = data.nodes.filter(n => {
            if (laneFilter !== 'all' && n.data.lane !== laneFilter) return false;
            if (typeFilter !== 'all' && n.type !== typeFilter) return false;
            if (searchQuery && !n.data.label.toLowerCase().includes(searchQuery.toLowerCase())) return false;
            return true;
        });

        const filteredIds = new Set(filteredNodes.map(n => n.id));
        const filteredEdges = data.edges.filter(e => filteredIds.has(e.source) && filteredIds.has(e.target));

        // Compute hierarchical positions
        const positions = computeHierarchicalPositions(filteredNodes, filteredEdges);

        // Drill-down: dim nodes not connected to focused node
        const connectedToFocus = focusedNodeId
            ? getConnectedIds(focusedNodeId, filteredEdges)
            : null;

        const flowNodes: Node[] = filteredNodes.map((node) => {
            const pos = positions.get(node.id) || { x: 0, y: 0 };
            const isDimmed = connectedToFocus && !connectedToFocus.has(node.id);
            return {
                id: node.id,
                type: node.type,
                data: node.data,
                position: pos,
                style: isDimmed ? { opacity: 0.2, transition: 'opacity 0.3s' } : { opacity: 1, transition: 'opacity 0.3s' },
            };
        });

        const flowEdges: Edge[] = filteredEdges.map((edge) => {
            const isDimmed = connectedToFocus && !connectedToFocus.has(edge.source) && !connectedToFocus.has(edge.target);
            return {
                id: edge.id,
                source: edge.source,
                target: edge.target,
                type: 'smoothstep',
                animated: !isDimmed,
                style: {
                    stroke: isDimmed ? '#1A1A1A' : '#2A2A2A',
                    strokeWidth: 1.5,
                    opacity: isDimmed ? 0.1 : 0.8,
                    transition: 'all 0.3s',
                },
                markerEnd: {
                    type: MarkerType.ArrowClosed,
                    color: isDimmed ? '#1A1A1A' : '#C9A962',
                    width: 20,
                    height: 20,
                },
            };
        });

        setNodes(flowNodes);
        setEdges(flowEdges);
        setGraph(data.nodes, data.edges);
    }

    useEffect(() => {
        if (!focusNodeId || !rfInstance) return;
        const node = nodes.find((n) => n.id === focusNodeId);
        if (!node) return;
        rfInstance.setCenter(node.position.x, node.position.y, { zoom: 1.05, duration: 600 });
    }, [focusNodeId, rfInstance, nodes]);

    const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
        const graphNode = useGraphStore.getState().nodes.find(n => n.id === node.id);
        if (graphNode) {
            setSelectedNode(graphNode);
        }
        // Toggle drill-down focus
        setFocusedNodeId(prev => prev === node.id ? null : node.id);
    }, [setSelectedNode]);

    const onPaneClick = useCallback(() => {
        setFocusedNodeId(null);
    }, []);

    const hasActiveFilters = laneFilter !== 'all' || typeFilter !== 'all' || searchQuery !== '';

    if (nodes.length === 0 && !rawData) {
        return (
            <div className={`flex flex-col items-center justify-center w-full h-full ${backgroundClassName || 'bg-[#0B0F14]'}`}>
                <div className="w-10 h-10 border-2 border-gold/30 border-t-gold rounded-full animate-spin mb-4" />
                <div className="text-[10px] text-gold/40 font-bold tracking-[0.3em] uppercase">Initializing Vault Map...</div>
            </div>
        );
    }

    return (
        <div className={`absolute inset-0 ${backgroundClassName || 'bg-[#0B0F14]'}`}>
            {/* Filter toolbar */}
            <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
                <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[10px] font-bold tracking-wider transition-colors ${hasActiveFilters
                        ? 'bg-[#C9A962]/20 text-[#C9A962] border border-[#C9A962]/30'
                        : 'bg-[#141414]/80 text-[#444444] border border-[#2A2A2A] hover:text-[#B8B8B8]'
                        }`}
                >
                    <Filter size={10} />
                    {hasActiveFilters ? 'Filtered' : 'Filter'}
                </button>

                <button
                    onClick={handleSync}
                    disabled={isSyncing}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[10px] font-bold tracking-wider transition-colors ${isSyncing
                        ? 'bg-[#C9A962]/10 text-[#C9A962]/50 border border-[#C9A962]/20 cursor-not-allowed'
                        : 'bg-[#141414]/80 text-[#444444] border border-[#2A2A2A] hover:text-[#B8B8B8]'
                        }`}
                >
                    <RefreshCw size={10} className={isSyncing ? 'animate-spin' : ''} />
                    {isSyncing ? 'Syncing...' : 'Sync'}
                </button>

                {showFilters && (
                    <div className="flex items-center gap-2 bg-[#141414]/90 border border-[#2A2A2A] rounded-lg px-3 py-2 backdrop-blur-sm">
                        {/* Search */}
                        <div className="relative">
                            <Search size={10} className="absolute left-2 top-1/2 -translate-y-1/2 text-[#444444]" />
                            <input
                                type="text"
                                placeholder="Search..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                className="bg-[#0B0F14] border border-[#2A2A2A] rounded text-[10px] text-[#B8B8B8] pl-6 pr-2 py-1 w-28 focus:outline-none focus:border-[#C9A962]/30"
                            />
                        </div>

                        {/* Lane filter */}
                        <div className="flex items-center gap-1">
                            {(['all', 'green', 'amber', 'red'] as LaneFilter[]).map(lane => (
                                <button
                                    key={lane}
                                    onClick={() => setLaneFilter(lane)}
                                    className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wider transition-colors ${laneFilter === lane
                                        ? lane === 'green' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                            : lane === 'amber' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                                : lane === 'red' ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                                    : 'bg-[#C9A962]/10 text-[#C9A962] border border-[#C9A962]/20'
                                        : 'bg-[#0B0F14] text-[#444444] border border-[#2A2A2A] hover:text-[#B8B8B8]'
                                        }`}
                                >
                                    {lane === 'all' ? 'All' : lane}
                                </button>
                            ))}
                        </div>

                        {/* Type filter */}
                        <div className="flex items-center gap-1">
                            {(['all', 'workspace', 'feature', 'ideation'] as TypeFilter[]).map(type => (
                                <button
                                    key={type}
                                    onClick={() => setTypeFilter(type)}
                                    className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wider transition-colors ${typeFilter === type
                                        ? 'bg-[#C9A962]/10 text-[#C9A962] border border-[#C9A962]/20'
                                        : 'bg-[#0B0F14] text-[#444444] border border-[#2A2A2A] hover:text-[#B8B8B8]'
                                        }`}
                                >
                                    {type === 'all' ? 'All' : type}
                                </button>
                            ))}
                        </div>

                        {hasActiveFilters && (
                            <button
                                onClick={() => { setLaneFilter('all'); setTypeFilter('all'); setSearchQuery(''); }}
                                className="text-[#444444] hover:text-[#B8B8B8] transition-colors"
                            >
                                <X size={12} />
                            </button>
                        )}
                    </div>
                )}

                {/* Drill-down indicator */}
                {focusedNodeId && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[10px] font-bold bg-[#C9A962]/10 text-[#C9A962] border border-[#C9A962]/20">
                        <span>Focused</span>
                        <button onClick={() => setFocusedNodeId(null)} className="hover:text-white">
                            <X size={10} />
                        </button>
                    </div>
                )}
            </div>

            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeClick={onNodeClick}
                onPaneClick={onPaneClick}
                nodeTypes={nodeTypes}
                fitView
                onInit={setRfInstance}
            >
                <Controls />
                <Background color="#141414" gap={20} size={1} />
            </ReactFlow>
        </div>
    );
}
