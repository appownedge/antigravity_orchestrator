import { useState, useEffect } from 'react';
import { Copy, Check, Shield, Search, Terminal, Zap, Info } from 'lucide-react';
import { AI_MODELS, type AIModel, type AIPromptTemplate, type BuildStep } from '../../types/aiModels';
import { fetchAgents, invokeAgent, type SpecializedAgent } from '../../api/controlTowerApi';

interface AIOrchestratorPanelProps {
  sectionName: string;
  sectionDescription: string;
  recommendedModel: AIModel;
  buildPlan: BuildStep[];
  prompts: AIPromptTemplate[];
  parallelWork?: string[];
  onStepStatusChange?: (stepId: string, status: BuildStep['status']) => void;
}

export function AIOrchestratorPanel({
  sectionName,
  sectionDescription,
  recommendedModel,
  buildPlan,
  prompts,
  parallelWork = [],
  onStepStatusChange,
}: AIOrchestratorPanelProps) {
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [agents, setAgents] = useState<SpecializedAgent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<SpecializedAgent | null>(null);
  const [invokingAgent, setInvokingAgent] = useState(false);
  const [agentPrompt, setAgentPrompt] = useState<string | null>(null);

  const modelConfig = AI_MODELS[recommendedModel];

  useEffect(() => {
    fetchAgents().then(setAgents).catch(console.error);
  }, []);

  const handleCopyPrompt = async (prompt: string, id: string) => {
    await navigator.clipboard.writeText(prompt);
    setCopiedPromptId(id);
    setTimeout(() => setCopiedPromptId(null), 2000);
  };

  const handleInvokeAgent = async (agentId: string) => {
    setInvokingAgent(true);
    setAgentPrompt(null);
    try {
      const res = await invokeAgent(agentId, {
        subject: sectionName,
        details: sectionDescription
      });
      setAgentPrompt(res.generatedPrompt);
    } catch (err) {
      console.error(err);
    } finally {
      setInvokingAgent(false);
    }
  };

  const handleStepClick = (step: BuildStep) => {
    if (!onStepStatusChange) return;

    const nextStatus: Record<BuildStep['status'], BuildStep['status']> = {
      'planned': 'in-progress',
      'in-progress': 'completed',
      'completed': 'planned',
    };

    onStepStatusChange(step.id, nextStatus[step.status]);
  };

  const completedSteps = buildPlan.filter(s => s.status === 'completed').length;
  const totalSteps = buildPlan.length;

  return (
    <div className="h-full overflow-y-auto bg-slate-900/60 text-slate-100 custom-scrollbar">
      <div className="p-6 space-y-8">
        {/* Specialized Agents Registry */}
        <div>
          <div className="text-[10px] font-bold text-amber-500/80 tracking-[0.2em] mb-4 uppercase">
            🛡️ Specialized Agent Registry
          </div>
          <div className="grid grid-cols-2 gap-3">
            {agents.map(agent => (
              <button
                key={agent.id}
                onClick={() => {
                  setSelectedAgent(agent);
                  handleInvokeAgent(agent.id);
                }}
                className={`flex items-start gap-3 p-3 rounded-lg border transition-all text-left ${selectedAgent?.id === agent.id
                    ? 'bg-amber-500/10 border-amber-500/50'
                    : 'bg-slate-800/40 border-slate-700/50 hover:border-slate-500'
                  }`}
              >
                <div className="text-xl mt-0.5">{agent.icon}</div>
                <div>
                  <div className="text-xs font-bold text-slate-100">{agent.name}</div>
                  <div className="text-[9px] text-slate-400 mt-0.5 line-clamp-1">{agent.description}</div>
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[8px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300 uppercase tracking-tighter">
                      {agent.framework}
                    </span>
                    {agent.hasWebAccess && (
                      <span className="text-[8px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 uppercase tracking-tighter">
                        Web Access
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {selectedAgent && (
            <div className="mt-4 bg-[#0B0F14] rounded-lg border border-amber-500/30 overflow-hidden animate-in fade-in slide-in-from-top-2">
              <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm">{selectedAgent.icon}</span>
                  <span className="text-xs font-bold text-amber-500">{selectedAgent.name} Output</span>
                </div>
                {agentPrompt && (
                  <button
                    onClick={() => handleCopyPrompt(agentPrompt, selectedAgent.id)}
                    className="text-[10px] flex items-center gap-1 text-amber-500 hover:text-amber-400"
                  >
                    {copiedPromptId === selectedAgent.id ? <Check size={10} /> : <Copy size={10} />}
                    {copiedPromptId === selectedAgent.id ? 'Copied' : 'Copy RAPS Prompt'}
                  </button>
                )}
              </div>
              <div className="p-4">
                {invokingAgent ? (
                  <div className="flex flex-col items-center justify-center py-6 gap-3">
                    <Zap className="text-amber-500 animate-pulse" size={20} />
                    <div className="text-[10px] text-slate-400 animate-pulse uppercase tracking-[0.2em]">Synthesizing Framework...</div>
                  </div>
                ) : agentPrompt ? (
                  <pre className="text-[11px] text-slate-300 whitespace-pre-wrap font-mono leading-relaxed max-h-[300px] overflow-y-auto custom-scrollbar">
                    {agentPrompt}
                  </pre>
                ) : (
                  <div className="text-xs text-slate-500 text-center py-4 italic">Select an agent to generate specialized context.</div>
                )}
              </div>
              {selectedAgent.hasWebAccess && (
                <div className="px-4 py-2 bg-blue-500/5 border-t border-blue-500/20 flex items-center gap-2">
                  <Info size={12} className="text-blue-400" />
                  <span className="text-[9px] text-blue-300">This agent is instructed to perform deep research via Brave Search.</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="h-px bg-slate-800" />

        {/* Recommended Model */}
        <div>
          <div className="text-[10px] font-bold text-amber-500/80 tracking-[0.2em] mb-3 uppercase">
            🎯 Strategic Recommendation
          </div>
          <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700/50">
            <div className="flex items-center gap-3 mb-2">
              <span className="text-2xl">{modelConfig.icon}</span>
              <div className="flex-1">
                <div className="font-semibold text-sm" style={{ color: modelConfig.color }}>
                  {modelConfig.name}
                </div>
                <div className="text-xs text-slate-400">{modelConfig.bestFor}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {modelConfig.strengths.map((strength) => (
                <span
                  key={strength}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-slate-700/50 text-slate-300"
                >
                  {strength}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Build Plan */}
        <div>
          <div className="text-[10px] font-bold text-amber-500/80 tracking-[0.2em] mb-3 uppercase">
            📋 Orchestrated Build Plan ({completedSteps}/{totalSteps})
          </div>
          <div className="bg-slate-800/60 rounded-lg p-4 border border-slate-700/50 space-y-3">
            {buildPlan.map((step) => (
              <div
                key={step.id}
                onClick={() => handleStepClick(step)}
                className="flex items-start gap-3 cursor-pointer hover:bg-slate-700/30 p-2 rounded transition-colors"
              >
                <div className="flex items-center justify-center w-5 h-5 mt-0.5">
                  {step.status === 'completed' ? (
                    <div className="w-4 h-4 bg-green-500 rounded flex items-center justify-center">
                      <Check size={10} className="text-slate-900" />
                    </div>
                  ) : step.status === 'in-progress' ? (
                    <div className="w-4 h-4 bg-amber-500 rounded" />
                  ) : (
                    <div className="w-4 h-4 border-2 border-slate-600 rounded" />
                  )}
                </div>
                <div className="flex-1">
                  <div
                    className={`text-sm ${step.status === 'completed'
                        ? 'text-slate-400 line-through'
                        : step.status === 'in-progress'
                          ? 'text-slate-100 font-medium'
                          : 'text-slate-400'
                      }`}
                  >
                    {step.description}
                  </div>
                  {step.assignedModel && (
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[10px] text-slate-500">
                        {AI_MODELS[step.assignedModel].icon} {AI_MODELS[step.assignedModel].name}
                      </span>
                      {step.description.toLowerCase().includes('audit') && (
                        <span className="text-[8px] px-1 bg-red-500/20 text-red-400 rounded border border-red-500/20 uppercase">Audit</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Parallel Work */}
        {parallelWork.length > 0 && (
          <div className="bg-slate-800/30 rounded-lg p-3 border border-amber-500/20">
            <div className="flex items-center gap-2 text-[10px] font-bold text-amber-500 mb-2 uppercase tracking-wider">
              <Zap size={12} />
              <span>Parallel Execution Available</span>
            </div>
            <ul className="space-y-1">
              {parallelWork.map((work, idx) => (
                <li key={idx} className="text-xs text-slate-400 pl-4 flex items-center gap-2">
                  <div className="w-1 h-1 rounded-full bg-slate-600" />
                  {work}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* AI Prompts */}
        <div>
          <div className="text-[10px] font-bold text-amber-500/80 tracking-[0.2em] mb-4 uppercase">
            🤖 Specialized RAPS Prompts
          </div>
          <div className="space-y-4">
            {prompts.map((promptTemplate) => {
              const model = AI_MODELS[promptTemplate.model];
              const isCopied = copiedPromptId === promptTemplate.label;

              return (
                <div
                  key={promptTemplate.label}
                  className="bg-slate-800/60 rounded-lg p-4 border border-slate-700/50"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{model.icon}</span>
                      <div>
                        <div className="text-xs font-bold" style={{ color: model.color }}>
                          {model.name}
                        </div>
                        <div className="text-[9px] text-slate-500 uppercase tracking-tighter">{promptTemplate.label}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleCopyPrompt(promptTemplate.prompt, promptTemplate.label)}
                      className={`px-3 py-1.5 rounded text-[10px] font-bold transition-all uppercase tracking-wider ${isCopied
                          ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                          : 'bg-slate-700/50 text-slate-300 hover:bg-slate-700 border border-slate-600/50'
                        }`}
                    >
                      {isCopied ? (
                        <span className="flex items-center gap-1">
                          <Check size={12} /> Copied
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Copy size={12} /> Copy Prompt
                        </span>
                      )}
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-300 bg-[#0B0F14] rounded p-4 font-mono leading-relaxed border border-slate-700/30 max-h-[200px] overflow-y-auto custom-scrollbar">
                    {promptTemplate.prompt}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

