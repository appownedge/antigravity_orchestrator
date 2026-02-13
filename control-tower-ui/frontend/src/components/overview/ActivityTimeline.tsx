interface ActivityEvent {
    title: string;
    timestamp: string;
    metadata?: string;
    type: 'error' | 'success' | 'info' | 'neutral';
    errorDetail?: string;
}

interface ActivityTimelineProps {
    events: ActivityEvent[];
}

const eventColors = {
    error: 'border-red-500',
    success: 'border-[#d4af35]',
    info: 'border-blue-500',
    neutral: 'border-gray-600',
};

export function ActivityTimeline({ events }: ActivityTimelineProps) {
    return (
        <div className="relative pl-2">
            {/* Vertical Line */}
            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-[#27272a]" />

            {events.map((event, index) => (
                <div key={index} className={`relative pl-6 group ${index < events.length - 1 ? 'pb-8' : ''}`}>
                    <div
                        className={`absolute left-0 top-1.5 w-3.5 h-3.5 bg-[#070707] border-2 ${eventColors[event.type]} rounded-full z-10`}
                    />
                    <div className="flex flex-col">
                        <span className={`text-sm font-medium ${event.type === 'neutral' ? 'text-gray-300' : 'text-gray-200'}`}>
                            {event.title}
                        </span>
                        <span className="text-xs text-gray-500 mt-1">{event.timestamp}</span>
                        {event.metadata && <span className="text-xs text-gray-400 mt-1">{event.metadata}</span>}
                        {event.errorDetail && (
                            <div className="mt-2 p-2 rounded bg-[#1c1c1c] border border-[#27272a] text-xs font-mono text-red-300">
                                {event.errorDetail}
                            </div>
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
}
