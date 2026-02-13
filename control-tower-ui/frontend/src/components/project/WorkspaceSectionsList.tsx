import type { WorkspaceSection } from '../../api/controlTowerApi';

interface SectionWithProgress extends WorkspaceSection {
  progress?: {
    completed: number;
    total: number;
  };
}

import { CheckCircle2, AlertCircle, PlayCircle, Circle } from 'lucide-react';

function statusIndicator(status: WorkspaceSection['status']) {
  switch (status) {
    case 'done':
      return <CheckCircle2 size={12} className="text-emerald-500" />;
    case 'blocked':
      return <AlertCircle size={12} className="text-red-500" />;
    case 'in_progress':
      return <PlayCircle size={12} className="text-[#C9A962]" />;
    default:
      return <Circle size={12} className="text-[#333333]" />;
  }
}

export function WorkspaceSectionsList(props: {
  sections: SectionWithProgress[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { sections, selectedId, onSelect } = props;

  // Calculate overall progress
  const totalCompleted = sections.filter(s => s.status === 'done').length;
  const totalInProgress = sections.filter(s => s.status === 'in_progress').length;
  const totalNotStarted = sections.filter(s => s.status === 'planned').length;

  return (
    <div className="h-full flex flex-col bg-[#0B0F14]">
      <div className="p-7">
        <div className="text-[10px] font-bold tracking-[0.2em] text-[#C9A962] mb-6 uppercase">
          App Architecture
        </div>

        {/* Progress Indicators */}
        <div className="flex items-center gap-4 mb-8 px-1">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span className="text-[10px] text-[#666666] font-mono leading-none">{totalCompleted}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[#C9A962]" />
            <span className="text-[10px] text-[#666666] font-mono leading-none">{totalInProgress}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[#2A2A2A]" />
            <span className="text-[10px] text-[#666666] font-mono leading-none">{totalNotStarted}</span>
          </div>
        </div>

        <div className="space-y-1">
          {sections.length === 0 ? (
            <div className="text-xs text-[#444444] italic pt-4">
              Initializing vault sections…
            </div>
          ) : (
            sections.map((s) => {
              const active = s.id === selectedId;
              return (
                <button
                  key={s.id}
                  onClick={() => onSelect(s.id)}
                  className={`w-full text-left px-0 py-3 transition-all border-b border-white/[0.03] group relative ${active ? 'opacity-100' : 'opacity-60 hover:opacity-100'
                    }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs font-medium tracking-wide truncate ${active ? 'text-[#C9A962]' : 'text-[#B8B8B8] group-hover:text-white'}`}>
                        {s.name}
                      </div>
                      {s.progress && (
                        <div className="text-[9px] text-[#666666] mt-1.5 tracking-wider uppercase font-mono">
                          {s.progress.completed} / {s.progress.total} Completed
                        </div>
                      )}
                    </div>
                    {active && <div className="w-1 h-1 rounded-full bg-[#C9A962] shadow-[0_0_8px_#C9A962]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

