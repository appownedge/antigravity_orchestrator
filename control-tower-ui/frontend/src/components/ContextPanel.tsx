import { useEffect, useState } from 'react';
import { X, Info, Layers, Tag, ExternalLink, MessageSquare, AlertTriangle } from 'lucide-react';
import { useGraphStore } from '../store/graphStore';
import { fetchNode } from '../api/controlTowerApi';
import { WorkspaceSectionsPanel } from './workspace/WorkspaceSectionsPanel';
import { HealthPanel } from './workspace/HealthPanel';
import type { WorkspaceSectionsDoc } from '../api/controlTowerApi';
import { MarkdownRenderer } from './MarkdownRenderer';

export function ContextPanel(props: {
    variant?: 'overlay' | 'inline';
    workspaceContext?: { vaultId: string; name: string };
    sectionsDoc?: WorkspaceSectionsDoc | null;
    sectionsLoading?: boolean;
    onSectionsDocChange?: (doc: WorkspaceSectionsDoc) => void;
    onSaveSections?: (doc: WorkspaceSectionsDoc) => Promise<void>;
    selectedSectionId?: string | null;
    onSelectSection?: (id: string) => void;
}) {
    const {
        variant = 'overlay',
        workspaceContext,
        sectionsDoc,
        sectionsLoading,
        onSectionsDocChange,
        onSaveSections,
        selectedSectionId,
        onSelectSection,
    } = props;
    const { selectedNode, setSelectedNode } = useGraphStore();
    const [details, setDetails] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (selectedNode) {
            loadDetails();
        } else {
            setDetails(null);
            setError(null);
        }
    }, [selectedNode]);

    async function loadDetails() {
        if (!selectedNode) return;
        setLoading(true);
        setError(null);
        try {
            const baseId = selectedNode.data.vaultId || selectedNode.data.label;
            const data = await fetchNode(selectedNode.type, baseId);
            setDetails(data);
        } catch (err: any) {
            setError(err.message || 'Failed to fetch node details');
            setDetails(null);
        } finally {
            setLoading(false);
        }
    }

    if (!selectedNode) return null;

    return (
        <div
            className={`${variant === 'overlay'
                ? 'absolute right-0 top-0 bottom-0 w-[450px] z-50 shadow-2xl'
                : 'h-full w-full'
                } bg-[#0B0F14] text-slate-100 border-l border-[#2A2A2A] flex flex-col`}
        >
            {/* Header */}
            <div className="flex items-center justify-between px-7 py-5 border-b border-[#2A2A2A] bg-[#141414]/40 backdrop-blur-md">
                <div className="flex items-center gap-4">
                    <div className="p-2.5 bg-[#C9A962]/10 rounded-lg text-[#C9A962] border border-[#C9A962]/20">
                        {selectedNode.type === 'workspace' && <Layers size={18} />}
                        {selectedNode.type === 'feature' && <Tag size={18} />}
                        {selectedNode.type === 'ideation' && <Info size={18} />}
                    </div>
                    <div>
                        <h2 className="font-medium text-white tracking-wide" style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '1.25rem' }}>
                            {selectedNode.data.label}
                        </h2>
                        <p className="text-[9px] text-[#666666] uppercase tracking-[0.2em] font-bold mt-0.5">{selectedNode.type}</p>
                    </div>
                </div>
                <button
                    onClick={() => setSelectedNode(null)}
                    className="p-2 hover:bg-white/5 rounded-full transition-all text-[#666666] hover:text-[#B8B8B8] active:scale-95"
                >
                    <X size={18} />
                </button>
            </div>

            {/* Content */}
            <div className="flex-grow overflow-y-auto p-7 custom-scrollbar">
                {loading ? (
                    <div className="flex flex-col items-center justify-center h-64 text-[#666666] space-y-4">
                        <div className="w-8 h-8 border-2 border-[#C9A962] border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-[10px] font-bold tracking-widest uppercase">Syncing Vault Data…</p>
                    </div>
                ) : error ? (
                    <div className="p-7 bg-red-500/5 border border-red-500/10 rounded-xl text-center space-y-4">
                        <AlertTriangle className="mx-auto text-red-400" size={28} />
                        <h3 className="font-bold text-red-200 text-sm">Vault Connection Failed</h3>
                        <p className="text-xs text-red-200/50 leading-relaxed font-light">{error}</p>
                        <button
                            onClick={loadDetails}
                            className="text-[10px] font-bold text-red-400 uppercase tracking-widest hover:text-red-300 transition-colors"
                        >
                            Retry Handshake
                        </button>
                    </div>
                ) : details ? (
                    <div className="space-y-10">
                        {/* Status Grid */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-5 bg-[#141414]/50 rounded-xl border border-[#2A2A2A]">
                                <p className="text-[9px] uppercase text-[#666666] font-bold mb-3 tracking-[0.15em]">System Status</p>
                                <div className="flex items-center gap-2.5">
                                    <div className={`w-2 h-2 rounded-full ${details.data?.locked ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.4)]' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]'}`} />
                                    <p className="text-xs font-semibold text-white">{details.data?.status || 'Active'}</p>
                                </div>
                            </div>
                            <div className="p-5 bg-[#141414]/50 rounded-xl border border-[#2A2A2A]">
                                <p className="text-[9px] uppercase text-[#666666] font-bold mb-3 tracking-[0.15em]">Execution Lane</p>
                                <p className={`text-xs font-bold tracking-wide ${details.data?.lane === 'red' ? 'text-red-400' : details.data?.lane === 'amber' ? 'text-[#C9A962]' : 'text-emerald-400'}`}>
                                    {details.data?.lane?.toUpperCase() || 'STABLE'}
                                </p>
                            </div>
                        </div>

                        {/* Health Panel for Workspaces */}
                        {selectedNode.type === 'workspace' && selectedNode.data.vaultId && (
                            <div className="border border-[#2A2A2A] rounded-xl overflow-hidden bg-[#141414]/30">
                                <div className="px-6 py-3 border-b border-[#2A2A2A] bg-[#C9A962]/5">
                                    <h3 className="text-[9px] font-bold text-[#C9A962] uppercase tracking-[0.2em]">
                                        Workspace Health
                                    </h3>
                                </div>
                                <HealthPanel workspaceId={selectedNode.data.vaultId} />
                            </div>
                        )}

                        {workspaceContext && sectionsDoc && onSectionsDocChange && onSaveSections && (
                            <WorkspaceSectionsPanel
                                vaultId={workspaceContext.vaultId}
                                workspaceName={workspaceContext.name}
                                doc={sectionsDoc}
                                loadingSections={sectionsLoading}
                                onDocChange={onSectionsDocChange}
                                onSaveDoc={onSaveSections}
                                selectedSectionId={selectedSectionId}
                                onSelectSection={onSelectSection}
                            />
                        )}

                        {/* Content Body */}
                        <div className="space-y-4">
                            <div className="flex items-center justify-between pb-3 border-b border-[#2A2A2A]">
                                <span className="text-[9px] font-bold text-[#666666] flex items-center gap-2 uppercase tracking-widest">
                                    <ExternalLink size={12} />
                                    Vault Path
                                </span>
                                <span className="text-[9px] font-mono text-[#B8B8B8] bg-white/5 px-2.5 py-1 rounded tracking-tight">{selectedNode.data.path}</span>
                            </div>

                            <div className="bg-[#141414]/40 rounded-2xl p-7 border border-[#2A2A2A]/50 min-h-[300px] shadow-inner">
                                <MarkdownRenderer content={details.content || '*Vault record is empty*'} />
                            </div>
                        </div>

                        {/* Scoped Chat Box */}
                        <div className="pt-8 border-t border-[#2A2A2A]">
                            <div className="p-6 bg-gradient-to-br from-[#141414] to-[#0B0F14] rounded-2xl border border-[#2A2A2A] shadow-lg">
                                <div className="flex items-center gap-3 text-[#C9A962] mb-3">
                                    <MessageSquare size={18} />
                                    <h3 className="font-bold text-xs tracking-wide text-white uppercase">Contextual Briefing</h3>
                                </div>
                                <p className="text-[11px] text-[#666666] mb-6 leading-relaxed">
                                    Consult the Antigravity Orchestrator regarding <span className="text-[#C9A962] font-semibold">{selectedNode.data.label}</span>.
                                </p>
                                <div className="flex gap-2">
                                    <input
                                        disabled
                                        placeholder="Intelligence Link (Phase 4)"
                                        className="flex-grow bg-white/5 border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-[10px] text-[#444444] font-medium cursor-not-allowed"
                                    />
                                    <div className="w-10 h-10 flex items-center justify-center bg-[#1A1A1A] border border-[#2A2A2A] rounded-xl text-[#2A2A2A] transition-all">
                                        <ExternalLink size={14} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-500 space-y-4">
                        <Info size={48} className="opacity-20" />
                        <p className="text-sm font-medium italic">Selecting node context...</p>
                    </div>
                )}
            </div>
        </div>
    );
}

