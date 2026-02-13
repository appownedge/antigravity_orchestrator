import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { GraphNode } from '../../api/controlTowerApi';
import { Tag, ShieldCheck } from 'lucide-react';

function getLaneColor(lane: string | null, locked: boolean) {
    if (locked) return 'bg-slate-900/40 border-slate-800 opacity-60';

    switch (lane) {
        case 'green':
            return 'bg-slate-900/80 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.08)]';
        case 'amber':
            return 'bg-slate-900/80 border-gold/40 shadow-[0_0_15px_rgba(201,169,98,0.08)]';
        case 'red':
            return 'bg-slate-900/80 border-red-500/40 shadow-[0_0_15px_rgba(239,68,68,0.1)]';
        default:
            return 'bg-slate-900/80 border-gold/20 shadow-[0_0_15px_rgba(201,169,98,0.04)]';
    }
}

export const FeatureNode = memo(({ data }: NodeProps<GraphNode['data']>) => {
    const colorClass = getLaneColor(data.lane, data.locked);

    return (
        <div className={`px-4 py-3 rounded-xl border ${colorClass} min-w-[150px] text-white backdrop-blur-sm`}>
            <Handle type="target" position={Position.Top} className="!bg-slate-800 !w-1.5 !h-1.5 border-none" />
            <div className="flex items-center justify-between mb-2">
                <div className="font-medium text-sm tracking-tight" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                    {data.label}
                </div>
                <Tag size={12} className="text-gold/50" />
            </div>

            <div className="flex flex-col gap-1">
                <div className="text-[8px] text-[#C9A962] tracking-[0.2em] font-bold uppercase py-0.5 px-1.5 bg-gold/5 rounded w-fit">
                    {data.lane || 'STABLE'} LANE
                </div>
                <div className="text-[9px] text-slate-500 mt-1 uppercase tracking-tighter">{data.status}</div>
            </div>
            <Handle type="source" position={Position.Bottom} className="!bg-slate-800 !w-1.5 !h-1.5 border-none" />
        </div>
    );
});

FeatureNode.displayName = 'FeatureNode';
