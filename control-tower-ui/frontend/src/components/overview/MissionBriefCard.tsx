import type { MissionBrief } from '../../api/controlTowerApi';

interface MissionBriefCardProps {
    brief: MissionBrief;
    onStartMission: () => void;
    onSendToAntigravity?: () => void;
    isStarting?: boolean;
    isSendingToAntigravity?: boolean;
}

const chainLabels: Record<string, { label: string; color: string }> = {
    full_chain: { label: 'Full Chain', color: 'text-red-400' },
    standard_chain: { label: 'Standard Chain', color: 'text-yellow-400' },
    quick_chain: { label: 'Quick Chain', color: 'text-green-400' },
};

const agentIcons: Record<string, string> = {
    builder: 'construction',
    critic: 'rate_review',
    tester: 'bug_report',
    verifier: 'verified',
    implementer: 'code',
    reviewer: 'rate_review',
};

const agentColors: Record<string, string> = {
    builder: 'border-blue-500 bg-blue-500/10',
    critic: 'border-red-500 bg-red-500/10',
    tester: 'border-yellow-500 bg-yellow-500/10',
    verifier: 'border-green-500 bg-green-500/10',
    implementer: 'border-blue-500 bg-blue-500/10',
    reviewer: 'border-red-500 bg-red-500/10',
};

const agentIconColors: Record<string, string> = {
    builder: 'text-blue-400',
    critic: 'text-red-400',
    tester: 'text-yellow-400',
    verifier: 'text-green-400',
    implementer: 'text-blue-400',
    reviewer: 'text-red-400',
};

export function MissionBriefCard({ brief, onStartMission, onSendToAntigravity, isStarting, isSendingToAntigravity }: MissionBriefCardProps) {
    const chainInfo = chainLabels[brief.chainType] || { label: brief.chainType, color: 'text-gray-400' };

    return (
        <div className="space-y-6">
            {/* Brief Header */}
            <div className="bg-gradient-to-br from-[#121212] to-[#1c1c1c] border border-[#27272a] rounded-xl p-6">
                <div className="flex items-start justify-between mb-4">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <span className="material-icons-round text-[#d4af35] text-xl">rocket_launch</span>
                            <h3 className="text-lg font-semibold text-white">{brief.title}</h3>
                        </div>
                        <p className="text-sm text-gray-400">
                            Target: <span className="text-gray-300 font-medium">{brief.targetWorkspace}</span>
                            <span className="mx-2 text-gray-600">|</span>
                            <span className="text-gray-300 font-medium">{brief.technology}</span>
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded border border-[#27272a] bg-[#1c1c1c] ${chainInfo.color}`}>
                            {chainInfo.label}
                        </span>
                    </div>
                </div>

                {/* Metadata Tags */}
                <div className="flex flex-wrap gap-2 mt-3">
                    <span className="text-xs px-2 py-0.5 rounded bg-[#070707] border border-[#27272a] text-gray-400 font-mono">
                        {brief.metadata.complexity} complexity
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-[#070707] border border-[#27272a] text-gray-400 font-mono">
                        {brief.metadata.riskLevel} risk
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-[#070707] border border-[#27272a] text-gray-400 font-mono">
                        {brief.agents.length} agents
                    </span>
                    {brief.metadata.workspaceHasUncommittedChanges && (
                        <span className="text-xs px-2 py-0.5 rounded bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 font-mono">
                            uncommitted changes
                        </span>
                    )}
                </div>
            </div>

            {/* Execution Flow */}
            <div className="bg-[#121212] border border-[#27272a] rounded-xl p-6">
                <h4 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                    <span className="material-icons-round text-gray-500 text-lg">account_tree</span>
                    Execution Flow
                </h4>

                <div className="space-y-3">
                    {brief.executionMode.steps.map((step, idx) => (
                        <div key={idx} className="flex items-center gap-3">
                            {/* Phase Number */}
                            <div className="w-8 h-8 rounded-full bg-[#1c1c1c] border border-[#27272a] flex items-center justify-center text-xs font-bold text-[#d4af35] shrink-0">
                                {step.phase}
                            </div>

                            {/* Agents in this phase */}
                            <div className={`flex-1 flex ${step.mode === 'parallel' ? 'gap-2' : 'gap-2'}`}>
                                {step.agents.map((agentId) => {
                                    const agent = brief.agents.find((a) => a.id === agentId);
                                    if (!agent) return null;
                                    return (
                                        <div
                                            key={agentId}
                                            className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${agentColors[agentId] || 'border-gray-600 bg-gray-600/10'} flex-1`}
                                        >
                                            <span className={`material-icons-round text-base ${agentIconColors[agentId] || 'text-gray-400'}`}>
                                                {agentIcons[agentId] || 'smart_toy'}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="text-xs font-medium text-white capitalize truncate">{agentId}</p>
                                                <p className="text-[10px] text-gray-500 truncate">{agent.role.slice(0, 40)}...</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Mode badge */}
                            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${step.mode === 'parallel'
                                ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                                : 'bg-gray-700/30 text-gray-400 border border-gray-600/30'
                                }`}>
                                {step.mode}
                            </span>

                            {/* Connector Arrow (except last) */}
                            {idx < brief.executionMode.steps.length - 1 && (
                                <span className="material-icons-round text-gray-600 text-sm shrink-0 hidden">
                                    arrow_downward
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {/* Agent Details */}
            <div className="bg-[#121212] border border-[#27272a] rounded-xl p-6">
                <h4 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                    <span className="material-icons-round text-gray-500 text-lg">groups</span>
                    Agent Details
                </h4>

                <div className="space-y-4">
                    {brief.agents.map((agent) => (
                        <details key={agent.id} className="group">
                            <summary className="flex items-center gap-3 cursor-pointer p-3 rounded-lg hover:bg-[#1c1c1c]/50 transition-colors">
                                <span className={`material-icons-round text-base ${agentIconColors[agent.id] || 'text-gray-400'}`}>
                                    {agentIcons[agent.id] || 'smart_toy'}
                                </span>
                                <div className="flex-1 min-w-0">
                                    <span className="text-sm font-medium text-white capitalize">{agent.id}</span>
                                    <span className="text-xs text-gray-500 ml-2">{agent.role.slice(0, 60)}</span>
                                </div>
                                {agent.hasSocratic && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#d4af35]/10 text-[#d4af35] border border-[#d4af35]/20">
                                        Socratic
                                    </span>
                                )}
                                <span className="material-icons-round text-gray-500 text-sm group-open:rotate-180 transition-transform">
                                    expand_more
                                </span>
                            </summary>
                            <div className="mt-2 ml-9 space-y-2">
                                <div className="text-xs">
                                    <span className="text-gray-500 uppercase tracking-wider">Personality:</span>
                                    <p className="text-gray-300 mt-0.5 leading-relaxed">{agent.personality}</p>
                                </div>
                                <div className="text-xs">
                                    <span className="text-gray-500 uppercase tracking-wider">Scope:</span>
                                    <p className="text-gray-300 mt-0.5 leading-relaxed">{agent.scope}</p>
                                </div>
                            </div>
                        </details>
                    ))}
                </div>
            </div>

            {/* Scope Paths */}
            {brief.metadata.scopePaths.length > 0 && (
                <div className="bg-[#121212] border border-[#27272a] rounded-xl p-6">
                    <h4 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                        <span className="material-icons-round text-gray-500 text-lg">folder</span>
                        Scope
                    </h4>
                    <div className="flex flex-wrap gap-2">
                        {brief.metadata.scopePaths.map((p, i) => (
                            <span key={i} className="text-xs font-mono text-gray-400 px-2 py-1 rounded bg-[#070707] border border-[#27272a]">
                                {p}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-3">
                {/* Send to Antigravity Button */}
                {onSendToAntigravity && (
                    <button
                        onClick={onSendToAntigravity}
                        disabled={isSendingToAntigravity}
                        className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold px-6 py-3.5 rounded-lg shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 group"
                    >
                        {isSendingToAntigravity ? (
                            <>
                                <span className="material-icons-round text-lg animate-spin">progress_activity</span>
                                <span>Sending to Antigravity...</span>
                            </>
                        ) : (
                            <>
                                <span className="material-icons-round text-lg">smart_toy</span>
                                <span>Send to Antigravity Agent</span>
                                <span className="material-icons-round text-lg group-hover:translate-x-0.5 transition-transform">
                                    arrow_forward
                                </span>
                            </>
                        )}
                    </button>
                )}

                {/* Launch Mission Button */}
                <button
                    onClick={onStartMission}
                    disabled={isStarting}
                    className="w-full bg-[#d4af35] hover:bg-yellow-500 disabled:opacity-50 disabled:cursor-not-allowed text-black font-semibold px-6 py-3.5 rounded-lg shadow-glow-strong hover:shadow-glow transition-all flex items-center justify-center gap-2 group"
                >
                    {isStarting ? (
                        <>
                            <span className="material-icons-round text-lg animate-spin">progress_activity</span>
                            <span>Starting Mission...</span>
                        </>
                    ) : (
                        <>
                            <span className="material-icons-round text-lg">rocket_launch</span>
                            <span>Launch Mission</span>
                            <span className="material-icons-round text-lg group-hover:translate-x-0.5 transition-transform">
                                arrow_forward
                            </span>
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
