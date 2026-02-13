import { memo } from 'react';
import { Handle, Position } from 'reactflow';
import type { NodeProps } from 'reactflow';
import type { GraphNode } from '../../api/controlTowerApi';
import { Lock, Layers } from 'lucide-react';

function getLaneColor(lane: string | null, locked: boolean) {
    if (locked) return 'bg-slate-900/40 border-slate-800 opacity-60';

    switch (lane) {
        case 'green':
            return 'bg-slate-900/80 border-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.1)]';
        case 'amber':
            return 'bg-slate-900/80 border-gold/40 shadow-[0_0_20px_rgba(201,169,98,0.1)]';
        case 'red':
            return 'bg-slate-900/80 border-red-500/40 shadow-[0_0_20px_rgba(239,68,68,0.1)]';
        default:
            return 'bg-slate-900/80 border-gold/20 shadow-[0_0_20px_rgba(201,169,98,0.05)]';
    }
}

export const WorkspaceNode = memo(({ data }: NodeProps<GraphNode['data']>) => {
    const colorClass = getLaneColor(data.lane, data.locked);

    return (
        <div className={`px-5 py-4 rounded-2xl border ${colorClass} min-w-[200px] text-white backdrop-blur-md`}>
            <Handle type="target" position={Position.Top} className="!bg-slate-800 !w-2 !h-2 border-none" />
            <div className="flex items-start justify-between mb-3">
                <div className="font-medium text-base tracking-tight" style={{ fontFamily: 'Cormorant Garamond, serif' }}>
                    {data.label}
                </div>
                <div className="flex items-center gap-2">
                    {data.healthScore !== undefined && (
                        <div className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${data.healthScore >= 80 ? 'bg-emerald-500/20 text-emerald-400' :
                                data.healthScore >= 50 ? 'bg-amber-500/20 text-amber-400' :
                                    'bg-red-500/20 text-red-400'
                            }`}>
                            {data.healthScore}
                        </div>
                    )}
                    <Layers size={14} className="text-gold/60" />
                </div>
            </div>

            <div className="flex flex-col gap-1.5">
                <div className="text-[9px] text-slate-500 uppercase tracking-[0.2em] font-bold">
                    {data.ecosystem === 'ownedge' ? '🔗 OWNEDGE PROTOCOL' : '🔒 ISOLATED VAULT'}
                </div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/[0.03]">
                    <div className="text-[9px] text-slate-600 font-mono">v{data.contractVersion}</div>
                    {data.locked && (
                        <div className="flex items-center gap-1 text-[9px] text-red-400 font-bold uppercase tracking-tighter">
                            <Lock size={10} /> Locked
                        </div>
                    )}
                </div>
            </div>
            <Handle type="source" position={Position.Bottom} className="!bg-slate-800 !w-2 !h-2 border-none" />
        </div>
    );
});

WorkspaceNode.displayName = 'WorkspaceNode';
