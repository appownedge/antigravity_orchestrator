interface SecurityAlertProps {
    title: string;
    description: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    tags: string[];
}

const severityStyles = {
    critical: {
        badge: 'bg-red-500 text-black',
        border: 'border-red-500/20',
        bg: 'bg-red-500/10',
    },
    high: {
        badge: 'bg-red-500 text-black',
        border: 'border-red-500/20',
        bg: 'bg-red-500/10',
    },
    medium: {
        badge: 'bg-yellow-500 text-black',
        border: 'border-yellow-500/20',
        bg: 'bg-yellow-500/10',
    },
    low: {
        badge: 'bg-blue-500 text-black',
        border: 'border-blue-500/20',
        bg: 'bg-blue-500/10',
    },
};

const severityLabels = {
    critical: 'CRITICAL',
    high: 'HIGH',
    medium: 'MEDIUM',
    low: 'LOW',
};

export function SecurityAlert({ title, description, severity, tags }: SecurityAlertProps) {
    const styles = severityStyles[severity];

    return (
        <div className="bg-gradient-to-br from-[#121212] to-[#1c1c1c] border border-[#27272a] rounded-xl p-6">
            <div className="flex items-start gap-4">
                <div className={`p-3 ${styles.bg} rounded-lg border ${styles.border}`}>
                    <span className="material-icons-round text-red-400">gpp_bad</span>
                </div>
                <div>
                    <div className="flex items-center gap-3 mb-1">
                        <h3 className="font-semibold text-white">{title}</h3>
                        <span className={`${styles.badge} text-[10px] font-bold px-2 py-0.5 rounded uppercase`}>
                            {severityLabels[severity]}
                        </span>
                    </div>
                    <p className="text-sm text-gray-400 leading-relaxed mb-3">{description}</p>
                    <div className="flex gap-2">
                        {tags.map((tag, index) => (
                            <span
                                key={index}
                                className="px-2 py-1 rounded bg-[#121212] border border-[#27272a] text-xs text-gray-400 font-mono"
                            >
                                {tag}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
