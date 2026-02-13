import { create } from 'zustand';
import type { GraphNode, GraphEdge } from '../api/controlTowerApi';

interface GraphStore {
    nodes: GraphNode[];
    edges: GraphEdge[];
    selectedNode: GraphNode | null;
    setGraph: (nodes: GraphNode[], edges: GraphEdge[]) => void;
    setSelectedNode: (node: GraphNode | null) => void;
}

export const useGraphStore = create<GraphStore>((set) => ({
    nodes: [],
    edges: [],
    selectedNode: null,
    setGraph: (nodes, edges) => set({ nodes, edges }),
    setSelectedNode: (node) => set({ selectedNode: node }),
}));
