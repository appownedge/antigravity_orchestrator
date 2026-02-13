interface IssueListItemProps {
    title: string;
    filePath: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
}

const severityColors = {
    critical: 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]',
    high: 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]',
    medium: 'bg-yellow-500',
    low: 'bg-blue-500',
};

export function IssueListItem({ title, filePath, severity }: IssueListItemProps) {
    return (
        <div className="flex items-center justify-between p-3 rounded-lg bg-[#1c1c1c]/50 border border-transparent hover:border-[#27272a] transition-all">
            <div className="flex items-center gap-3">
                <div className={`w-2 h-2 rounded-full ${severityColors[severity]}`} />
                <span className="text-gray-200 text-sm font-medium">{title}</span>
            </div>
            <span className="text-xs font-mono text-gray-500">{filePath}</span>
        </div>
    );
}
