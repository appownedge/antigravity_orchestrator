import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { RiskLane, SectionStatus, WorkspaceSection } from '../../api/controlTowerApi';

const STATUS_OPTIONS: { value: SectionStatus; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'done', label: 'Done' },
];

const RISK_OPTIONS: { value: RiskLane; label: string }[] = [
  { value: 'green', label: 'Green (safe)' },
  { value: 'amber', label: 'Amber (medium)' },
  { value: 'red', label: 'Red (risky)' },
];

function makeId(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

export function EditSectionModal(props: {
  open: boolean;
  onClose: () => void;
  sections: WorkspaceSection[];
  section: WorkspaceSection | null;
  onSave: (updated: WorkspaceSection) => void;
  onDelete: (id: string) => void;
}) {
  const { open, onClose, sections, section, onSave, onDelete } = props;
  const [draft, setDraft] = useState<WorkspaceSection | null>(section);

  useEffect(() => {
    setDraft(section);
  }, [section]);

  const dependencyOptions = useMemo(() => {
    return sections.filter((s) => s.id !== section?.id);
  }, [sections, section?.id]);

  if (!open || !draft) return null;

  function update<K extends keyof WorkspaceSection>(key: K, value: WorkspaceSection[K]) {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }

  function updateList(key: 'paths' | 'dependsOn' | 'doneMeans', idx: number, value: string) {
    setDraft((d) => {
      if (!d) return d;
      const list = [...(d[key] || [])] as string[];
      list[idx] = value;
      return { ...d, [key]: list } as WorkspaceSection;
    });
  }

  function addToList(key: 'paths' | 'doneMeans') {
    setDraft((d) => {
      if (!d) return d;
      const list = [...(d[key] || [])] as string[];
      list.push('');
      return { ...d, [key]: list } as WorkspaceSection;
    });
  }

  function removeFromList(key: 'paths' | 'doneMeans', idx: number) {
    setDraft((d) => {
      if (!d) return d;
      const list = [...(d[key] || [])] as string[];
      list.splice(idx, 1);
      return { ...d, [key]: list } as WorkspaceSection;
    });
  }

  function toggleDep(id: string) {
    setDraft((d) => {
      if (!d) return d;
      const set = new Set(d.dependsOn || []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...d, dependsOn: [...set] };
    });
  }

  function handleSave() {
    const current = draft;
    if (!current) return;

    const cleaned: WorkspaceSection = {
      ...current,
      status: current.status || 'planned',
      risk: current.risk || 'green',
      id: current.id?.trim() ? current.id : makeId(current.name),
      name: current.name.trim() || 'Section',
      paths: (current.paths || []).map((p) => p.trim()).filter(Boolean),
      doneMeans: (current.doneMeans || []).map((d) => d.trim()).filter(Boolean),
      dependsOn: (current.dependsOn || []).map((d) => d.trim()).filter(Boolean),
    };
    onSave(cleaned);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[2300] bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-slate-800">
          <div>
            <h3 className="font-bold text-slate-100">Edit Section</h3>
            <div className="text-[10px] text-slate-500 font-mono">{draft.id}</div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-800 text-slate-400">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-bold text-slate-200 mb-1">Name</div>
              <input
                value={draft.name}
                onChange={(e) => update('name', e.target.value)}
                className="w-full text-xs border border-slate-800 rounded-lg px-3 py-2 bg-slate-950 text-slate-200"
              />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-200 mb-1">What it is (1 sentence)</div>
              <input
                value={draft.whatItIs || ''}
                onChange={(e) => update('whatItIs', e.target.value)}
                className="w-full text-xs border border-slate-800 rounded-lg px-3 py-2 bg-slate-950 text-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-bold text-slate-200 mb-1">Status</div>
              <select
                value={draft.status}
                onChange={(e) => update('status', e.target.value as any)}
                className="w-full text-xs border border-slate-800 rounded-lg px-3 py-2 bg-slate-950 text-slate-200"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <div className="text-xs font-bold text-slate-200 mb-1">Risk</div>
              <select
                value={draft.risk}
                onChange={(e) => update('risk', e.target.value as any)}
                className="w-full text-xs border border-slate-800 rounded-lg px-3 py-2 bg-slate-950 text-slate-200"
              >
                {RISK_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="text-xs font-bold text-slate-200">Paths (where this section lives)</div>
              <button onClick={() => addToList('paths')} className="text-xs font-bold text-blue-600 hover:underline">
                + Add path
              </button>
            </div>
            <div className="space-y-2">
              {(draft.paths || []).length === 0 && (
                <div className="text-[11px] text-slate-500">Add folders like `lib/screens/home` or `src/features/progress`.</div>
              )}
              {(draft.paths || []).map((p, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    value={p}
                    onChange={(e) => updateList('paths', idx, e.target.value)}
                    className="flex-1 text-xs border border-slate-800 rounded-lg px-3 py-2 font-mono bg-slate-950 text-slate-200"
                  />
                  <button
                    onClick={() => removeFromList('paths', idx)}
                    className="px-2 text-xs font-bold text-slate-400 hover:text-red-400"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="text-xs font-bold text-slate-200">Done means (checklist)</div>
              <button onClick={() => addToList('doneMeans')} className="text-xs font-bold text-blue-600 hover:underline">
                + Add item
              </button>
            </div>
            <div className="space-y-2">
              {(draft.doneMeans || []).length === 0 && (
                <div className="text-[11px] text-slate-500">Add 3–7 items like “User can open screen without crashes”.</div>
              )}
              {(draft.doneMeans || []).map((d, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    value={d}
                    onChange={(e) => updateList('doneMeans', idx, e.target.value)}
                    className="flex-1 text-xs border border-slate-800 rounded-lg px-3 py-2 bg-slate-950 text-slate-200"
                  />
                  <button
                    onClick={() => removeFromList('doneMeans', idx)}
                    className="px-2 text-xs font-bold text-slate-400 hover:text-red-400"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-200 mb-1">Depends on (must happen first)</div>
            <div className="grid grid-cols-2 gap-2">
              {dependencyOptions.length === 0 ? (
                <div className="text-[11px] text-slate-500">No other sections yet.</div>
              ) : (
                dependencyOptions.map((opt) => (
                  <label key={opt.id} className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={(draft.dependsOn || []).includes(opt.id)}
                      onChange={() => toggleDep(opt.id)}
                    />
                    {opt.name}
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <button
              onClick={() => { onDelete(draft.id); onClose(); }}
              className="text-xs font-bold text-red-300 hover:underline"
            >
              Delete section
            </button>
            <div className="flex gap-2">
              <button onClick={onClose} className="px-3 py-2 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700">
                Cancel
              </button>
              <button onClick={handleSave} className="px-3 py-2 rounded-lg text-xs font-bold bg-slate-950 text-white hover:bg-black">
                Save
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
