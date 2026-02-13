import type { GraphData } from '../../api/controlTowerApi';

export function filterGraphForWorkspace(graph: GraphData, workspaceId: string): GraphData {
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const include = new Set<string>();
  include.add(workspaceId);

  const featureIds = edges
    .filter((e) => e.source === workspaceId || e.target === workspaceId)
    .map((e) => (e.source === workspaceId ? e.target : e.source))
    .filter((id) => nodeMap.get(id)?.type === 'feature');

  featureIds.forEach((id) => include.add(id));

  edges.forEach((e) => {
    if (featureIds.includes(e.target) && nodeMap.get(e.source)?.type === 'ideation') {
      include.add(e.source);
    }
    if (featureIds.includes(e.source) && nodeMap.get(e.target)?.type === 'ideation') {
      include.add(e.target);
    }
  });

  const filteredNodes = nodes.filter((n) => include.has(n.id));
  const filteredEdges = edges.filter((e) => include.has(e.source) && include.has(e.target));

  return { nodes: filteredNodes, edges: filteredEdges };
}

