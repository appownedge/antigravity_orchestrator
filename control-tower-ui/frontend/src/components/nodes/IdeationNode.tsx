import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { GraphNode } from '../../api/controlTowerApi';
import { Sparkles, Ban } from 'lucide-react';

export const IdeationNode = memo(({ data }: NodeProps<GraphNode['data']>) => {
    const colorClass = data.locked
        ? 'bg-slate-900/40 border-slate-800 opacity-60'
        : 'bg-slate-900/70 border-gold/30 shadow-[0_0_15px_rgba(201,169,98,0.05)]';

    return (
        <div className={`px-4 py-3 rounded-xl border ${colorClass} min-w-[140px] text-white backdrop-blur-sm`}>
            <Handle type="target" position={Position.Top} className="!bg-slate-800 !w-1.5 !h-1.5 border-none" />
            <div className="flex items-center gap-2 mb-1.5">
                <Sparkles size={12} className="text-gold" />
                <div className="font-medium text-xs tracking-tight">{data.label}</div>
            </div>
            <div className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">{data.status}</div>
            {data.locked && (
                <div className="flex items-center gap-1 text-[9px] text-red-400/80 mt-1">
                    <Ban size={10} /> Blocked
                </div>
            )}
            <Handle type="source" position={Position.Bottom} className="!bg-slate-800 !w-1.5 !h-1.5 border-none" />
        </div>
    );
});

IdeationNode.displayName = 'IdeationNode';
