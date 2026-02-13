import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';
import type { GraphData, GraphNode, WorkspaceSectionsDoc } from '../../api/controlTowerApi';
import { fetchWorkspaceSections, saveWorkspaceSections } from '../../api/controlTowerApi';
import { useGraphStore } from '../../store/graphStore';
import { GraphCanvas } from '../GraphCanvas';
import { ContextPanel } from '../ContextPanel';
import { WorkspaceSectionsList } from './WorkspaceSectionsList';
import { filterGraphForWorkspace } from './graphFilters';
import { AIOrchestratorPanel } from '../ai/AIOrchestratorPanel';
import { generateSectionBuildPlan, generateSectionBuildPlanFromAI } from '../../utils/aiOrchestration';
import type { BuildStep, SectionBuildPlan } from '../../types/aiModels';
import { generateExampleSections } from '../../utils/exampleSections';

export function ProjectScreen(props: {
  graph: GraphData;
  workspaceNode: GraphNode;
  onBack: () => void;
}) {
  const { graph, workspaceNode, onBack } = props;
  const { setSelectedNode } = useGraphStore();

  const workspaceVaultId = (workspaceNode.data.vaultId || workspaceNode.data.label).toLowerCase();
  const [sectionsDoc, setSectionsDoc] = useState<WorkspaceSectionsDoc | null>(null);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [showAIOrchestrator, setShowAIOrchestrator] = useState(false);
  const [buildPlanSteps, setBuildPlanSteps] = useState<Record<string, BuildStep[]>>({});
  const [aiPlans, setAIPlans] = useState<Record<string, SectionBuildPlan>>({});
  const [aiPlanLoading, setAIPlanLoading] = useState(false);

  const effectiveDoc: WorkspaceSectionsDoc = sectionsDoc || {
    workspaceVaultId: workspaceVaultId,
    updatedAt: null,
    sections: [],
  };

  const filteredGraph = useMemo(() => filterGraphForWorkspace(graph, workspaceNode.id), [graph, workspaceNode.id]);

  useEffect(() => {
    setSelectedNode(workspaceNode);
  }, [workspaceNode, setSelectedNode]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setSectionsLoading(true);
      try {
        const data = await fetchWorkspaceSections(workspaceVaultId);
        if (!cancelled) setSectionsDoc(data);
      } catch {
        if (!cancelled) setSectionsDoc({ workspaceVaultId, updatedAt: null, sections: [] });
      } finally {
        if (!cancelled) setSectionsLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [workspaceVaultId]);

  async function handleSaveSections(doc: WorkspaceSectionsDoc) {
    await saveWorkspaceSections(workspaceVaultId, doc);
    setSectionsDoc(doc);
  }

  function handleStepStatusChange(sectionId: string, stepId: string, newStatus: BuildStep['status']) {
    setBuildPlanSteps(prev => ({
      ...prev,
      [sectionId]: prev[sectionId]?.map(step =>
        step.id === stepId ? { ...step, status: newStatus } : step
      ) || [],
    }));
  }

  async function handleLoadExampleSections() {
    const exampleSections = generateExampleSections();
    const newDoc: WorkspaceSectionsDoc = {
      workspaceVaultId,
      updatedAt: new Date().toISOString(),
      sections: exampleSections,
    };
    await handleSaveSections(newDoc);
    // Auto-select first section and show AI Orchestrator
    setSelectedSectionId(exampleSections[0].id);
    setShowAIOrchestrator(true);
  }

  const selectedSection = effectiveDoc.sections.find(s => s.id === selectedSectionId);

  // When a section is selected, fetch AI plan (falls back to local if AI unavailable)
  useEffect(() => {
    if (!selectedSection || aiPlans[selectedSection.id]) return;
    let cancelled = false;
    setAIPlanLoading(true);
    generateSectionBuildPlanFromAI(selectedSection, effectiveDoc.sections, workspaceVaultId)
      .then(plan => {
        if (!cancelled) {
          setAIPlans(prev => ({ ...prev, [plan.sectionId]: plan }));
          setBuildPlanSteps(prev => ({ ...prev, [plan.sectionId]: plan.steps }));
        }
      })
      .finally(() => { if (!cancelled) setAIPlanLoading(false); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSectionId]);

  // Local fallback plan for immediate render
  const localBuildPlan = useMemo(() => {
    if (!selectedSection) return null;
    return generateSectionBuildPlan(selectedSection, effectiveDoc.sections);
  }, [selectedSection, effectiveDoc.sections]);

  const buildPlan = selectedSectionId
    ? (aiPlans[selectedSectionId] || localBuildPlan)
    : null;

  // Use stored (possibly AI-updated) steps, otherwise use plan steps
  const currentBuildSteps = selectedSectionId && buildPlanSteps[selectedSectionId]
    ? buildPlanSteps[selectedSectionId]
    : buildPlan?.steps || [];

  return (
    <div className="h-screen w-screen bg-slate-950 text-slate-100">
      <div className="h-16 flex items-center justify-between px-6 border-b border-[#2A2A2A] bg-[#141414]/70 backdrop-blur-md z-10 shrink-0">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3 pr-6 border-r border-[#2A2A2A]">
            <div className="w-7 h-7 rounded-lg bg-[#0B0F14] border border-[#C9A962]/30 flex items-center justify-center shadow-lg">
              <span className="text-xs font-bold text-[#C9A962]" style={{ fontFamily: 'Cormorant Garamond, serif' }}>A</span>
            </div>
            <div className="text-[8px] text-[#C9A962] tracking-[0.3em] uppercase font-bold opacity-80 mt-0.5">
              Vault
            </div>
          </div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#B8B8B8] hover:text-white transition-colors"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div className="h-6 w-px bg-[#2A2A2A]" />
          <div className="text-sm font-semibold tracking-wide" style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '1.25rem' }}>
            {workspaceNode.data.label}
          </div>
        </div>

        <div className="flex items-center gap-4">
          {effectiveDoc.sections.length === 0 && (
            <button
              onClick={handleLoadExampleSections}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded text-xs font-semibold bg-[#C9A962] text-[#0B0F14] hover:bg-[#D4AF37] transition-all shadow-lg shadow-[#C9A962]/10"
            >
              ✨ Load Example Sections
            </button>
          )}
          <button
            onClick={() => setShowAIOrchestrator(!showAIOrchestrator)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium transition-colors ${showAIOrchestrator
              ? 'bg-[#C9A962]/20 text-[#C9A962] border border-[#C9A962]/30'
              : 'bg-[#1A1A1A] text-[#B8B8B8] hover:text-white border border-[#2A2A2A]'
              }`}
          >
            <Sparkles size={14} className={aiPlanLoading ? 'animate-spin' : ''} />
            {aiPlanLoading ? 'Generating...' : showAIOrchestrator ? 'AI Orchestrator' : 'Show AI Orchestrator'}
          </button>
          <div className="text-[10px] text-[#666666] font-mono tracking-widest uppercase">{workspaceVaultId}</div>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar: 280px */}
        <div className="w-[280px] border-r border-[#2A2A2A] bg-[#0B0F14] flex flex-col shrink-0">
          <div className="px-7 pt-10 pb-4">
            <div className="flex items-center gap-3 mb-10">
              <div className="w-8 h-8 rounded-lg bg-[#0B0F14] border border-[#C9A962]/30 flex items-center justify-center shadow-lg">
                <span className="text-sm font-bold text-[#C9A962]" style={{ fontFamily: 'Cormorant Garamond, serif' }}>A</span>
              </div>
              <div className="text-[9px] text-[#C9A962] tracking-[0.3em] uppercase font-bold opacity-80 mt-1">
                Antigravity
              </div>
            </div>
          </div>

          <WorkspaceSectionsList
            sections={effectiveDoc.sections}
            selectedId={selectedSectionId}
            onSelect={(id) => setSelectedSectionId(id)}
          />
        </div>

        {/* Tree Panel: 340px */}
        <div className="w-[340px] border-r border-[#2A2A2A] bg-[#141414]/20 flex flex-col shrink-0 overflow-y-auto custom-scrollbar">
          <div className="p-7">
            <div className="flex items-center justify-between mb-8">
              <div className="text-[10px] text-[#444444] tracking-[0.3em] uppercase font-bold">Workspace Vault</div>
              <div className="h-px flex-1 bg-[#2A2A2A]/40 mx-4" />
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between group cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-white group-hover:text-[#C9A962] transition-colors">Elite Protocol Builder</div>
                  <div className="text-[10px] text-[#666666] mt-1 tracking-wider uppercase">Active Ideation</div>
                </div>
                <div className="w-2 h-2 rounded-full bg-[#C9A962]" />
              </div>
              <div className="h-px bg-[#2A2A2A] w-full" />
              <div className="text-xs text-[#B8B8B8] leading-relaxed">
                This workspace is currently syncing 2 high-risk ideation lanes. Parallel planner is active.
              </div>
            </div>
          </div>
        </div>

        {/* Action Panel: 580px */}
        <div className="w-[580px] border-r border-[#2A2A2A] bg-[#0B0F14] relative shrink-0">
          <GraphCanvas
            graphData={filteredGraph}
            focusNodeId={workspaceNode.id}
            backgroundClassName="bg-[#0B0F14]"
          />
        </div>

        {/* Context Panel: 1fr */}
        <div className="flex-1 bg-[#0B0F14] overflow-hidden">
          {showAIOrchestrator && buildPlan && selectedSection ? (
            <AIOrchestratorPanel
              sectionName={selectedSection.name}
              sectionDescription={selectedSection.whatItIs || ''}
              recommendedModel={buildPlan.recommendedModel}
              buildPlan={currentBuildSteps}
              prompts={buildPlan.prompts}
              parallelWork={buildPlan.canWorkInParallel}
              onStepStatusChange={(stepId, status) =>
                handleStepStatusChange(selectedSectionId!, stepId, status)
              }
            />
          ) : (
            <ContextPanel
              variant="inline"
              workspaceContext={{ vaultId: workspaceVaultId, name: workspaceNode.data.label }}
              sectionsDoc={effectiveDoc}
              sectionsLoading={sectionsLoading}
              onSectionsDocChange={(doc) => setSectionsDoc(doc)}
              onSaveSections={handleSaveSections}
              selectedSectionId={selectedSectionId}
              onSelectSection={(id) => setSelectedSectionId(id)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
