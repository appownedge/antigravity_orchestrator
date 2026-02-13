import type { MissionSummary } from '../../api/controlTowerApi';

interface MissionHistoryListProps {
    missions: MissionSummary[];
    onSelectMission: (missionId: string) => void;
    selectedMissionId?: string;
}

const statusStyles: Record<string, { bg: string; text: string; icon: string }> = {
    pending: { bg: 'bg-gray-700/30', text: 'text-gray-400', icon: 'schedule' },
    in_progress: { bg: 'bg-blue-500/10', text: 'text-blue-400', icon: 'play_circle' },
    completed: { bg: 'bg-green-500/10', text: 'text-green-400', icon: 'check_circle' },
    failed: { bg: 'bg-red-500/10', text: 'text-red-400', icon: 'error' },
};

function timeAgo(dateStr: string | null): string {
    if (!dateStr) return 'Not started';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
}

export function MissionHistoryList({ missions, onSelectMission, selectedMissionId }: MissionHistoryListProps) {
    if (missions.length === 0) {
        return (
            <div className="text-center py-8 text-gray-500">
                <span className="material-icons-round text-3xl mb-2 opacity-50">history</span>
                <p className="text-sm">No missions yet</p>
                <p className="text-xs mt-1 text-gray-600">Generate a mission brief to get started</p>
            </div>
        );
    }

    return (
        <div className="space-y-2">
            {missions.map((mission) => {
                const style = statusStyles[mission.status] || statusStyles.pending;
                const isSelected = mission.missionId === selectedMissionId;

                return (
                    <button
                        key={mission.missionId}
                        onClick={() => onSelectMission(mission.missionId)}
                        className={`w-full text-left p-3 rounded-lg border transition-all ${isSelected
                                ? 'bg-[#1c1c1c] border-[#d4af35]/50'
                                : 'bg-[#121212]/50 border-transparent hover:border-[#27272a] hover:bg-[#1c1c1c]/30'
                            }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-gray-200 truncate">{mission.title}</p>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className="text-xs text-gray-500">{mission.targetWorkspace}</span>
                                    <span className="text-gray-700">|</span>
                                    <span className="text-xs text-gray-500">
                                        {timeAgo(mission.startedAt || mission.completedAt)}
                                    </span>
                                </div>
                            </div>
                            <div className={`flex items-center gap-1 ${style.bg} ${style.text} px-2 py-0.5 rounded text-[10px] font-medium shrink-0`}>
                                <span className="material-icons-round text-xs">{style.icon}</span>
                                <span className="capitalize">{mission.status.replace('_', ' ')}</span>
                            </div>
                        </div>

                        {/* Agent Progress */}
                        {mission.agents.length > 0 && (
                            <div className="flex gap-1 mt-2">
                                {mission.agents.map((agent) => (
                                    <div
                                        key={agent.id}
                                        className={`h-1 flex-1 rounded-full ${agent.success === true
                                                ? 'bg-green-500'
                                                : agent.success === false
                                                    ? 'bg-red-500'
                                                    : agent.status === 'running'
                                                        ? 'bg-blue-500 animate-pulse'
                                                        : 'bg-gray-700'
                                            }`}
                                        title={`${agent.id}: ${agent.status}`}
                                    />
                                ))}
                            </div>
                        )}

                        {/* Verification Verdict */}
                        {mission.verification && (
                            <div className={`mt-2 text-[10px] font-mono ${mission.verification.verdict.status === 'pass'
                                    ? 'text-green-400'
                                    : mission.verification.verdict.status === 'fail'
                                        ? 'text-red-400'
                                        : 'text-yellow-400'
                                }`}>
                                Verdict: {mission.verification.verdict.status.toUpperCase()}
                                {mission.verification.verdict.issues.length > 0 && (
                                    <span className="text-gray-500 ml-1">
                                        ({mission.verification.verdict.issues.length} issue{mission.verification.verdict.issues.length !== 1 ? 's' : ''})
                                    </span>
                                )}
                            </div>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
