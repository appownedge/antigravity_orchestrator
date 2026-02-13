import { X, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { WorkspaceSection } from '../../api/controlTowerApi';
import { computeParallelPlan } from './sectionLogic';

function nameOf(sections: WorkspaceSection[], id: string) {
  return sections.find((s) => s.id === id)?.name || id;
}

export function ParallelPlannerModal(props: {
  open: boolean;
  onClose: () => void;
  sections: WorkspaceSection[];
}) {
  const { open, onClose, sections } = props;
  if (!open) return null;

  const plan = computeParallelPlan(sections);

  return (
    <div className="fixed inset-0 z-[2200] bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-emerald-300" size={18} />
            <h3 className="font-bold text-slate-100">Plan Parallel Work</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-800 text-slate-400">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 grid grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
              <ShieldCheck className="text-emerald-300" size={16} />
              Safe Together
            </div>
            <div className="text-[11px] text-slate-400">
              These pairs are unlikely to collide (different files + no dependencies).
            </div>
            <div className="space-y-2 max-h-[360px] overflow-auto pr-1">
              {plan.safePairs.length === 0 ? (
                <div className="text-xs text-slate-500">No safe pairs yet (add paths to sections first).</div>
              ) : (
                plan.safePairs.map((p) => (
                  <div key={`${p.a}-${p.b}`} className="p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10">
                    <div className="text-xs font-bold text-emerald-200">{nameOf(sections, p.a)} + {nameOf(sections, p.b)}</div>
                    <div className="text-[10px] text-emerald-200/70">Good candidates to run with two agents at once.</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
              <ShieldAlert className="text-amber-300" size={16} />
              Risky Together
            </div>
            <div className="text-[11px] text-slate-400">
              These pairs might collide. Run one at a time or tighten the section paths.
            </div>
            <div className="space-y-2 max-h-[360px] overflow-auto pr-1">
              {plan.riskyPairs.length === 0 ? (
                <div className="text-xs text-slate-500">No risky pairs detected.</div>
              ) : (
                plan.riskyPairs.map((p) => (
                  <div key={`${p.a}-${p.b}`} className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/10">
                    <div className="text-xs font-bold text-amber-200">{nameOf(sections, p.a)} + {nameOf(sections, p.b)}</div>
                    <ul className="mt-1 text-[10px] text-amber-200/70 list-disc list-inside">
                      {p.reasons.map((r) => <li key={r}>{r}</li>)}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
