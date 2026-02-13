import type { GraphNode } from '../../api/controlTowerApi';

interface WorkspaceCardProps {
    workspace: GraphNode;
    isSelected: boolean;
    onClick: () => void;
    issueCount?: number;
    riskLevel?: 'high' | 'medium' | 'low' | 'stable';
    status?: 'active' | 'idle';
    lastUpdated?: string;
}

const riskBadgeStyles = {
    high: 'bg-red-500/10 text-red-400 border-red-500/20',
    medium: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    low: 'bg-green-500/10 text-green-400 border-green-500/20',
    stable: 'bg-gray-700/30 text-gray-400 border-gray-600/30',
};

const riskLabels = {
    high: 'HIGH RISK',
    medium: 'MEDIUM RISK',
    low: 'LOW RISK',
    stable: 'STABLE',
};

export function WorkspaceCard({
    workspace,
    isSelected,
    onClick,
    issueCount = 0,
    riskLevel = 'stable',
    status = 'idle',
    lastUpdated = '2m ago',
}: WorkspaceCardProps) {
    const getIcon = () => {
        const label = workspace.data.label?.toLowerCase() || '';
        if (label.includes('commerce') || label.includes('shop')) return 'shopping_bag';
        if (label.includes('portfolio') || label.includes('site')) return 'web';
        if (label.includes('saas') || label.includes('platform')) return 'cloud_queue';
        if (label.includes('tool')) return 'build';
        if (label.includes('ceo') || label.includes('ops')) return 'business_center';
        return 'dataset';
    };

    return (
        <div
            onClick={onClick}
            className={`group relative rounded-lg p-5 border cursor-pointer transition-all ${isSelected
                    ? 'bg-[#1c1c1c] border-[#d4af35] shadow-glow'
                    : 'bg-[#121212] border-[#27272a] hover:border-gray-600 hover:bg-[#1c1c1c]/50'
                }`}
        >
            <div className="flex justify-between items-start mb-3">
                <div className="flex items-center gap-3">
                    <div
                        className={`p-2 rounded border ${isSelected
                                ? 'bg-gradient-to-br from-gray-800 to-black border-gray-700'
                                : 'bg-[#1c1c1c] border-gray-800 text-gray-400 group-hover:text-gray-200'
                            }`}
                    >
                        <span className={`material-icons-round text-lg ${isSelected ? 'text-[#d4af35]' : ''}`}>
                            {getIcon()}
                        </span>
                    </div>
                    <div>
                        <h3
                            className={`font-semibold ${isSelected ? 'text-white' : 'text-gray-300 group-hover:text-white'
                                } transition-colors`}
                        >
                            {workspace.data.label}
                        </h3>
                        <p className={`text-xs mt-0.5 ${isSelected ? 'text-[#d4af35]/80' : 'text-gray-500'}`}>
                            Updated {lastUpdated}
                        </p>
                    </div>
                </div>
                <span
                    className={`${riskBadgeStyles[riskLevel]} text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide border`}
                >
                    {riskLabels[riskLevel]}
                </span>
            </div>

            <div className="flex items-center justify-between text-sm text-gray-400 mt-4">
                <div className="flex items-center gap-1.5">
                    <span className="material-icons-round text-base text-gray-500">
                        {issueCount > 0 ? 'bug_report' : 'check_circle'}
                    </span>
                    <span>{issueCount > 0 ? `${issueCount} Issues` : 'No Issues'}</span>
                </div>
                <div className="flex items-center gap-1">
                    <div
                        className={`h-1.5 w-1.5 rounded-full ${status === 'active' ? 'bg-green-500' : 'bg-gray-600'}`}
                    />
                    <span className="text-xs capitalize">{status}</span>
                </div>
            </div>

            {/* Selection Indicator */}
            {isSelected && <div className="absolute -left-[1px] top-4 bottom-4 w-1 bg-[#d4af35] rounded-r" />}
        </div>
    );
}
