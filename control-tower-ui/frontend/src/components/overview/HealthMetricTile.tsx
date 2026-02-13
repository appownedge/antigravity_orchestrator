interface HealthMetricTileProps {
    label: string;
    value: number;
    icon: string;
    color: 'green' | 'blue' | 'yellow' | 'gray';
    progress: number;
}

const colorStyles = {
    green: {
        icon: 'text-green-500/50',
        bar: 'bg-green-500',
    },
    blue: {
        icon: 'text-blue-500/50',
        bar: 'bg-blue-500',
    },
    yellow: {
        icon: 'text-yellow-500/50',
        bar: 'bg-yellow-500',
    },
    gray: {
        icon: 'text-gray-500/50',
        bar: 'bg-gray-600',
    },
};

export function HealthMetricTile({ label, value, icon, color, progress }: HealthMetricTileProps) {
    const styles = colorStyles[color];

    return (
        <div className="bg-[#1c1c1c] border border-[#27272a] rounded-lg p-4 flex flex-col justify-between h-28 hover:border-gray-600 transition-colors">
            <span className="text-gray-400 text-xs font-medium uppercase tracking-wider">{label}</span>
            <div className="flex items-end justify-between">
                <span className="text-3xl font-bold text-white">{value}</span>
                <span className={`material-icons-round ${styles.icon}`}>{icon}</span>
            </div>
            <div className="w-full bg-gray-800 h-1 mt-2 rounded-full overflow-hidden">
                <div className={`${styles.bar} h-full`} style={{ width: `${progress}%` }} />
            </div>
        </div>
    );
}
