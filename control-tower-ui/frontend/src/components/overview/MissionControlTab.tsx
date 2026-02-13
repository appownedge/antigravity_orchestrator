import { useState, useEffect } from 'react';
import type { GraphNode, LiveWorkspaceScan, MissionBrief, MissionSummary, MissionTask } from '../../api/controlTowerApi';
import { generateMission, startMission, fetchMissions, sendMissionToAntigravity } from '../../api/controlTowerApi';
import { MissionBriefCard } from './MissionBriefCard';
import { MissionHistoryList } from './MissionHistoryList';

interface MissionControlTabProps {
    workspace: GraphNode;
    liveScan?: LiveWorkspaceScan;
}

type ViewState = 'form' | 'brief' | 'history-detail';

export function MissionControlTab({ workspace, liveScan }: MissionControlTabProps) {
    const [view, setView] = useState<ViewState>('form');
    const [isGenerating, setIsGenerating] = useState(false);
    const [isStarting, setIsStarting] = useState(false);
    const [isSendingToAntigravity, setIsSendingToAntigravity] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [antigravitySuccess, setAntigravitySuccess] = useState<string | null>(null);
    const [generatedBrief, setGeneratedBrief] = useState<MissionBrief | null>(null);
    const [missions, setMissions] = useState<MissionSummary[]>([]);
    const [selectedMissionId, setSelectedMissionId] = useState<string | undefined>();

    // Form state
    const [taskTitle, setTaskTitle] = useState('');
    const [taskDescription, setTaskDescription] = useState('');
    const [scopePaths, setScopePaths] = useState('');
    const [complexity, setComplexity] = useState<'low' | 'medium' | 'high'>('medium');
    const [riskLevel, setRiskLevel] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');

    // Load mission history
    useEffect(() => {
        fetchMissions()
            .then((data) => setMissions(data))
            .catch(() => { /* ignore - no missions yet */ });
    }, []);

    const handleGenerate = async () => {
        if (!taskTitle.trim()) {
            setError('Task title is required');
            return;
        }

        setIsGenerating(true);
        setError(null);

        const task: MissionTask = {
            title: taskTitle.trim(),
            description: taskDescription.trim(),
            targetWorkspace: workspace.data.label || 'Unknown',
            scopePaths: scopePaths.trim() ? scopePaths.split(',').map((s) => s.trim()) : undefined,
            complexity,
            riskLevel,
        };

        try {
            const result = await generateMission(task);
            setGeneratedBrief(result.brief);
            setView('brief');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to generate mission');
        } finally {
            setIsGenerating(false);
        }
    };

    const handleStartMission = async () => {
        if (!generatedBrief) return;

        setIsStarting(true);
        setError(null);

        try {
            await startMission(generatedBrief);
            // Refresh history
            const updated = await fetchMissions();
            setMissions(updated);
            // Reset form
            setView('form');
            setGeneratedBrief(null);
            setTaskTitle('');
            setTaskDescription('');
            setScopePaths('');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to start mission');
        } finally {
            setIsStarting(false);
        }
    };

    const handleSendToAntigravity = async () => {
        if (!generatedBrief) return;

        setIsSendingToAntigravity(true);
        setError(null);
        setAntigravitySuccess(null);

        try {
            const vaultId = workspace.data.vaultId || workspace.data.label || '';
            const result = await sendMissionToAntigravity(vaultId, generatedBrief);
            setAntigravitySuccess(result.filePath);
            // Don't reset the form - user might want to send to multiple agents or launch normally too
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to send mission to Antigravity');
        } finally {
            setIsSendingToAntigravity(false);
        }
    };


    const workspaceLabel = workspace.data.label || 'Workspace';
    const hasTooling = liveScan?.tooling;
    const skillCount = hasTooling?.skills?.length || 0;
    const mcpCount = hasTooling?.mcpServers?.length || 0;

    return (
        <div className="p-8 grid grid-cols-12 gap-8 relative z-10">
            {/* Left Column: Mission Form / Brief */}
            <div className="col-span-8 space-y-6">
                {/* Section Title */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <span className="material-icons-round text-[#d4af35]">rocket_launch</span>
                        <h2 className="text-lg font-semibold text-white">Mission Control</h2>
                    </div>
                    {view === 'brief' && (
                        <button
                            onClick={() => { setView('form'); setGeneratedBrief(null); }}
                            className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors"
                        >
                            <span className="material-icons-round text-sm">arrow_back</span>
                            New Mission
                        </button>
                    )}
                </div>

                {/* Error Banner */}
                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-start gap-3">
                        <span className="material-icons-round text-red-400 text-lg">error</span>
                        <div>
                            <p className="text-sm text-red-300 font-medium">Mission Error</p>
                            <p className="text-xs text-red-400/80 mt-0.5">{error}</p>
                        </div>
                        <button onClick={() => setError(null)} className="ml-auto text-red-400/50 hover:text-red-400">
                            <span className="material-icons-round text-sm">close</span>
                        </button>
                    </div>
                )}

                {/* Form View */}
                {view === 'form' && (
                    <div className="space-y-6">
                        {/* Workspace Context Banner */}
                        <div className="bg-[#121212] border border-[#27272a] rounded-xl p-5">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="p-2 rounded-lg bg-[#d4af35]/10 border border-[#d4af35]/20">
                                    <span className="material-icons-round text-[#d4af35]">dataset</span>
                                </div>
                                <div>
                                    <h3 className="text-sm font-semibold text-white">{workspaceLabel}</h3>
                                    <p className="text-xs text-gray-500">
                                        {liveScan?.projectTypes?.join(' + ') || 'Unknown type'}
                                        {liveScan?.git?.branch ? ` · ${liveScan.git.branch}` : ''}
                                    </p>
                                </div>
                            </div>
                            {(skillCount > 0 || mcpCount > 0) && (
                                <div className="flex gap-2 mt-2">
                                    {skillCount > 0 && (
                                        <span className="text-[10px] px-2 py-0.5 rounded bg-[#d4af35]/10 border border-[#d4af35]/20 text-[#d4af35]">
                                            {skillCount} skill{skillCount !== 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {mcpCount > 0 && (
                                        <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/20 text-purple-400">
                                            {mcpCount} MCP{mcpCount !== 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {liveScan?.tooling?.hasClaudeMd && (
                                        <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400">
                                            CLAUDE.md
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Task Form */}
                        <div className="bg-[#121212] border border-[#27272a] rounded-xl p-6 space-y-5">
                            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                                <span className="material-icons-round text-gray-500 text-lg">edit_note</span>
                                Define Mission Task
                            </h3>

                            {/* Title */}
                            <div>
                                <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1.5">Task Title</label>
                                <input
                                    className="w-full bg-[#070707] border border-[#27272a] rounded-lg py-2.5 px-4 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-[#d4af35]/50 focus:ring-1 focus:ring-[#d4af35]/50 transition-all"
                                    placeholder="e.g. Add user authentication to the API"
                                    value={taskTitle}
                                    onChange={(e) => setTaskTitle(e.target.value)}
                                />
                            </div>

                            {/* Description */}
                            <div>
                                <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1.5">Description</label>
                                <textarea
                                    className="w-full bg-[#070707] border border-[#27272a] rounded-lg py-2.5 px-4 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-[#d4af35]/50 focus:ring-1 focus:ring-[#d4af35]/50 transition-all resize-none"
                                    placeholder="Describe what needs to be done, acceptance criteria, constraints..."
                                    rows={4}
                                    value={taskDescription}
                                    onChange={(e) => setTaskDescription(e.target.value)}
                                />
                            </div>

                            {/* Scope Paths */}
                            <div>
                                <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1.5">
                                    Scope Paths <span className="text-gray-600">(comma separated, optional)</span>
                                </label>
                                <input
                                    className="w-full bg-[#070707] border border-[#27272a] rounded-lg py-2.5 px-4 text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-[#d4af35]/50 focus:ring-1 focus:ring-[#d4af35]/50 transition-all font-mono text-xs"
                                    placeholder="e.g. src/api, src/middleware/auth.ts"
                                    value={scopePaths}
                                    onChange={(e) => setScopePaths(e.target.value)}
                                />
                            </div>

                            {/* Complexity & Risk */}
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1.5">Complexity</label>
                                    <div className="flex gap-2">
                                        {(['low', 'medium', 'high'] as const).map((level) => (
                                            <button
                                                key={level}
                                                onClick={() => setComplexity(level)}
                                                className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-all capitalize ${complexity === level
                                                    ? 'bg-[#d4af35]/10 border-[#d4af35]/40 text-[#d4af35]'
                                                    : 'bg-[#070707] border-[#27272a] text-gray-500 hover:text-gray-300 hover:border-gray-600'
                                                    }`}
                                            >
                                                {level}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs text-gray-500 uppercase tracking-wider mb-1.5">Risk Level</label>
                                    <div className="flex gap-2">
                                        {(['low', 'medium', 'high', 'critical'] as const).map((level) => (
                                            <button
                                                key={level}
                                                onClick={() => setRiskLevel(level)}
                                                className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-all capitalize ${riskLevel === level
                                                    ? level === 'critical'
                                                        ? 'bg-red-500/10 border-red-500/40 text-red-400'
                                                        : level === 'high'
                                                            ? 'bg-yellow-500/10 border-yellow-500/40 text-yellow-400'
                                                            : 'bg-[#d4af35]/10 border-[#d4af35]/40 text-[#d4af35]'
                                                    : 'bg-[#070707] border-[#27272a] text-gray-500 hover:text-gray-300 hover:border-gray-600'
                                                    }`}
                                            >
                                                {level}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Generate Button */}
                        <button
                            onClick={handleGenerate}
                            disabled={isGenerating || !taskTitle.trim()}
                            className="w-full bg-[#d4af35] hover:bg-yellow-500 disabled:opacity-50 disabled:cursor-not-allowed text-black font-semibold px-6 py-3.5 rounded-lg shadow-glow-strong hover:shadow-glow transition-all flex items-center justify-center gap-2 group"
                        >
                            {isGenerating ? (
                                <>
                                    <span className="material-icons-round text-lg animate-spin">progress_activity</span>
                                    <span>Generating RAPS Mission Brief...</span>
                                </>
                            ) : (
                                <>
                                    <span className="material-icons-round text-lg">auto_awesome</span>
                                    <span>Generate Mission Brief</span>
                                    <span className="material-icons-round text-lg group-hover:translate-x-0.5 transition-transform">
                                        arrow_forward
                                    </span>
                                </>
                            )}
                        </button>

                        {/* How It Works */}
                        <div className="bg-[#121212]/50 border border-[#27272a] rounded-xl p-5">
                            <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">How RAPS Mission Briefs Work</h4>
                            <div className="grid grid-cols-4 gap-3">
                                {[
                                    { icon: 'person', label: 'Role', desc: 'Expert identity assigned to each agent' },
                                    { icon: 'shield', label: 'Armour', desc: 'Protection rules + available MCPs & skills' },
                                    { icon: 'psychology', label: 'Personality', desc: 'Behavioral traits matching agent job' },
                                    { icon: 'crop_free', label: 'Scope', desc: 'Exact boundaries of what to touch' },
                                ].map((item) => (
                                    <div key={item.label} className="text-center">
                                        <div className="w-10 h-10 rounded-lg bg-[#d4af35]/10 border border-[#d4af35]/20 flex items-center justify-center mx-auto mb-2">
                                            <span className="material-icons-round text-[#d4af35] text-lg">{item.icon}</span>
                                        </div>
                                        <p className="text-xs font-medium text-white">{item.label}</p>
                                        <p className="text-[10px] text-gray-500 mt-0.5">{item.desc}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Brief View */}
                {view === 'brief' && generatedBrief && (
                    <>
                        {/* Success Banner */}
                        {antigravitySuccess && (
                            <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-4 flex items-start gap-3">
                                <span className="material-icons-round text-purple-400 text-lg">check_circle</span>
                                <div className="flex-1">
                                    <p className="text-sm text-purple-300 font-medium">Mission sent to Antigravity!</p>
                                    <p className="text-xs text-purple-400/80 mt-0.5 font-mono">{antigravitySuccess}</p>
                                </div>
                                <button onClick={() => setAntigravitySuccess(null)} className="ml-auto text-purple-400/50 hover:text-purple-400">
                                    <span className="material-icons-round text-sm">close</span>
                                </button>
                            </div>
                        )}

                        <MissionBriefCard
                            brief={generatedBrief}
                            onStartMission={handleStartMission}
                            onSendToAntigravity={handleSendToAntigravity}
                            isStarting={isStarting}
                            isSendingToAntigravity={isSendingToAntigravity}
                        />
                    </>
                )}
            </div>

            {/* Right Sidebar: Mission History */}
            <div className="col-span-4 pl-4 border-l border-[#27272a] border-dashed border-opacity-30">
                <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                    <span className="material-icons-round text-gray-500 text-lg">history</span>
                    Mission History
                </h3>
                <MissionHistoryList
                    missions={missions}
                    onSelectMission={(id) => setSelectedMissionId(id)}
                    selectedMissionId={selectedMissionId}
                />
            </div>
        </div>
    );
}
