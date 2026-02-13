import './index.css';
import { useEffect, useState } from 'react';
import { fetchGraph } from './api/controlTowerApi';
import type { GraphData, GraphNode } from './api/controlTowerApi';
import { useGraphStore } from './store/graphStore';
import { OverviewScreen } from './components/overview/OverviewScreen';
import { WorkspaceMindmapScreen } from './components/workspace/WorkspaceMindmapScreen';

function App() {
  const [graph, setGraphData] = useState<GraphData | null>(null);
  const [selectedWorkspace, setSelectedWorkspace] = useState<GraphNode | null>(null);
  const { setGraph } = useGraphStore();

  const refreshGraph = async () => {
    const data = await fetchGraph();
    setGraphData(data);
    setGraph(data.nodes, data.edges);
  };

  useEffect(() => {
    refreshGraph();
  }, [setGraph]);

  if (!graph) {
    return (
      <div className="h-screen w-screen bg-[#070707] text-slate-200 flex items-center justify-center">
        Loading Control Tower…
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#070707] text-slate-100">
      {!selectedWorkspace ? (
        <OverviewScreen
          graph={graph}
          onSelectWorkspace={(ws) => setSelectedWorkspace(ws)}
        />
      ) : (
        <WorkspaceMindmapScreen
          graph={graph}
          workspaceNode={selectedWorkspace}
          onBack={() => setSelectedWorkspace(null)}
          onRefresh={refreshGraph}
        />
      )}
    </div>
  );
}

export default App;
