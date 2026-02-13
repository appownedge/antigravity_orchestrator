import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Layers, Loader2, Plus, RefreshCw, Sparkles, Workflow } from 'lucide-react';
import {
  fetchWorkspaceIndex,
  scanWorkspaceProgress,
} from '../../api/controlTowerApi';
import type { WorkspaceIndexResponse, WorkspaceSection, WorkspaceSectionsDoc, WorkspaceProgressScanResponse } from '../../api/controlTowerApi';
import { computeWorkspaceHealth, safePartnersFor } from './sectionLogic';
import { DiscoverSectionsModal } from './DiscoverSectionsModal';
import { ParallelPlannerModal } from './ParallelPlannerModal';
import { SectionDiscussModal } from './SectionDiscussModal';
import { EditSectionModal } from './EditSectionModal';

function badgeForStatus(status: WorkspaceSection['status']) {
  switch (status) {
    case 'done':
      return { text: 'Done', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/30', Icon: CheckCircle2 };
    case 'blocked':
      return { text: 'Blocked', cls: 'bg-red-500/20 text-red-200 border-red-500/30', Icon: AlertTriangle };
    case 'in_progress':
      return { text: 'In Progress', cls: 'bg-amber-500/20 text-amber-200 border-amber-500/30', Icon: Clock };
    default:
      return { text: 'Planned', cls: 'bg-slate-800 text-slate-300 border-slate-700', Icon: Layers };
  }
}

function newSection(): WorkspaceSection {
  return {
    id: `section_${Math.random().toString(16).slice(2, 8)}`,
    name: 'New Section',
    status: 'planned',
    risk: 'green',
    whatItIs: '',
    paths: [],
    dependsOn: [],
    doneMeans: [],
    notes: '',
  };
}

export function WorkspaceSectionsPanel(props: {
  vaultId: string;
  workspaceName: string;
  doc: WorkspaceSectionsDoc | null | undefined;
  loadingSections?: boolean;
  onDocChange?: (doc: WorkspaceSectionsDoc) => void;
  onSaveDoc?: (doc: WorkspaceSectionsDoc) => Promise<void>;
  selectedSectionId?: string | null;
  onSelectSection?: (id: string) => void;
}) {
  const { vaultId, workspaceName, doc, loadingSections, onDocChange, onSaveDoc, selectedSectionId, onSelectSection } = props;
  const [index, setIndex] = useState<WorkspaceIndexResponse | null>(null);
  const [progress, setProgress] = useState<WorkspaceProgressScanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [parallelOpen, setParallelOpen] = useState(false);
  const [discussOpen, setDiscussOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);

  const sections = doc?.sections || [];
  const health = computeWorkspaceHealth(sections);

  useEffect(() => {
    if (selectedSectionId) setActiveSectionId(selectedSectionId);
  }, [selectedSectionId]);

  const activeSection = useMemo(() => sections.find((s) => s.id === activeSectionId) || null, [sections, activeSectionId]);
  const progressById = useMemo(() => {
    const map = new Map<string, WorkspaceProgressScanResponse['results'][number]>();
    (progress?.results || []).forEach((r) => map.set(r.sectionId, r));
    return map;
  }, [progress]);

  async function handleSave(nextDoc: WorkspaceSectionsDoc) {
    if (!onSaveDoc) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveDoc(nextDoc);
    } catch (e: any) {
      setError(e.message || 'Could not save sections');
    } finally {
      setSaving(false);
    }
  }

  async function openDiscover() {
    setError(null);
    try {
      if (!index) {
        const data = await fetchWorkspaceIndex(vaultId);
        setIndex(data);
      }
      setDiscoverOpen(true);
    } catch (e: any) {
      setError(
        (e && e.message) ||
          'Could not scan the workspace folder. Check the workspace path in knowledge/status.yaml.'
      );
    }
  }

  async function updateProgress() {
    setError(null);
    try {
      const scan = await scanWorkspaceProgress(vaultId);
      setProgress(scan);
    } catch (e: any) {
      setError(
        (e && e.message) ||
          'Could not update progress. Check the workspace path in knowledge/status.yaml.'
      );
    }
  }

  function upsertSection(updated: WorkspaceSection) {
    const nextSections = sections.some((s) => s.id === updated.id)
      ? sections.map((s) => (s.id === updated.id ? updated : s))
      : [...sections, updated];
    const nextDoc: WorkspaceSectionsDoc = { workspaceVaultId: vaultId, updatedAt: doc?.updatedAt || null, sections: nextSections };
    onDocChange?.(nextDoc);
  }

  function deleteSection(id: string) {
    const nextDoc: WorkspaceSectionsDoc = {
      workspaceVaultId: vaultId,
      updatedAt: doc?.updatedAt || null,
      sections: sections.filter((s) => s.id !== id),
    };
    onDocChange?.(nextDoc);
  }

  const healthLabel =
    health === 'red' ? 'Needs attention' : health === 'amber' ? 'In motion' : 'All clear';

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900/70 rounded-2xl border border-slate-800 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Workspace</div>
            <div className="text-sm font-extrabold text-slate-100">{workspaceName}</div>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  health === 'red'
                    ? 'bg-red-500/20 text-red-200 border-red-500/30'
                    : health === 'amber'
                      ? 'bg-amber-500/20 text-amber-200 border-amber-500/30'
                      : 'bg-emerald-500/20 text-emerald-200 border-emerald-500/30'
                }`}
              >
                {health.toUpperCase()} • {healthLabel}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">{vaultId}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 justify-end">
            <button
              onClick={openDiscover}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 active:scale-[0.99]"
            >
              <Sparkles size={16} />
              Discover Sections
            </button>
            <button
              onClick={updateProgress}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-black active:scale-[0.99]"
            >
              <RefreshCw size={16} />
              Update Progress
            </button>
            <button
              onClick={() => setParallelOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold hover:bg-slate-700 active:scale-[0.99]"
            >
              <Workflow size={16} />
              Plan Parallel Work
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-xs font-extrabold text-slate-200">Sections</div>
        <div className="flex items-center gap-2">
          {saving && (
            <div className="text-[11px] text-slate-400 inline-flex items-center gap-2">
              <Loader2 className="animate-spin" size={14} /> Saving…
            </div>
          )}
          <button
            onClick={() => {
              const s = newSection();
              upsertSection(s);
              setActiveSectionId(s.id);
              onSelectSection?.(s.id);
              setEditOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <Plus size={16} />
            Add section
          </button>
          <button
            disabled={!doc}
            onClick={() => doc && handleSave(doc)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-500/20 border border-blue-500/30 text-xs font-bold text-blue-200 hover:bg-blue-500/30 disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-200">
          {error}
        </div>
      )}

      {loadingSections ? (
        <div className="p-6 text-xs text-slate-500 bg-slate-900/50 border border-slate-800 rounded-xl">
          Loading sections…
        </div>
      ) : sections.length === 0 ? (
        <div className="p-6 text-xs text-slate-400 bg-slate-900/50 border border-slate-800 rounded-xl">
          No sections yet. Click <b>Discover Sections</b> to have Claude suggest them, then import the JSON.
        </div>
      ) : (
        <div className="space-y-3">
          {sections.map((section) => {
            const badge = badgeForStatus(section.status);
            const progressInfo = progressById.get(section.id);
            const safeWith = safePartnersFor(sections, section.id)
              .slice(0, 3)
              .map((id) => sections.find((s) => s.id === id)?.name || id);

            return (
              <div
                key={section.id}
                className={`p-4 rounded-2xl border shadow-sm ${
                  selectedSectionId === section.id ? 'border-blue-500/40 bg-blue-500/10' : 'border-slate-800 bg-slate-900/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                        <badge.Icon size={12} /> {badge.text}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          section.risk === 'red'
                            ? 'bg-red-500/20 text-red-200 border-red-500/30'
                            : section.risk === 'amber'
                              ? 'bg-amber-500/20 text-amber-200 border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-200 border-emerald-500/30'
                        }`}
                      >
                        {section.risk.toUpperCase()} risk
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-extrabold text-slate-100 truncate">{section.name}</div>
                    {section.whatItIs && <div className="mt-1 text-xs text-slate-400">{section.whatItIs}</div>}

                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <div className="text-[11px] text-slate-300">
                        <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1">Safe to run with</div>
                        {safeWith.length === 0 ? (
                          <div className="text-slate-500">Not enough info yet</div>
                        ) : (
                          <ul className="list-disc list-inside">
                            {safeWith.map((n) => <li key={n}>{n}</li>)}
                          </ul>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1">Recent changes</div>
                        {!progress ? (
                          <div className="text-slate-500">Press “Update Progress”</div>
                        ) : progressInfo?.changedSinceLastScan ? (
                          <div className="text-slate-300">
                            {progressInfo.recentChanges.slice(0, 3).map((c) => (
                              <div key={c.path} className="font-mono text-[10px] truncate">{c.path}</div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-slate-500">No new changes</div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 shrink-0">
                    <button
                      onClick={() => { setActiveSectionId(section.id); onSelectSection?.(section.id); setDiscussOpen(true); }}
                      className="px-3 py-2 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-black"
                    >
                      Discuss → Prompt
                    </button>
                    <button
                      onClick={() => { setActiveSectionId(section.id); onSelectSection?.(section.id); setEditOpen(true); }}
                      className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-800"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => {
                        const updated = { ...section, status: section.status === 'done' ? 'in_progress' : 'done' } as WorkspaceSection;
                        upsertSection(updated);
                      }}
                      className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      Mark {section.status === 'done' ? 'In Progress' : 'Done'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DiscoverSectionsModal
        open={discoverOpen}
        onClose={() => setDiscoverOpen(false)}
        workspaceName={workspaceName}
        index={index}
        promptText=""
        onCopyPrompt={async () => {}}
        onImportSections={(imported) => {
          const nextDoc: WorkspaceSectionsDoc = { workspaceVaultId: vaultId, updatedAt: doc?.updatedAt || null, sections: imported };
          onDocChange?.(nextDoc);
        }}
      />

      <ParallelPlannerModal open={parallelOpen} onClose={() => setParallelOpen(false)} sections={sections} />

      <SectionDiscussModal
        open={discussOpen}
        onClose={() => setDiscussOpen(false)}
        workspaceName={workspaceName}
        section={activeSection}
        onSaveNotes={(id, notes) => {
          const s = sections.find((x) => x.id === id);
          if (!s) return;
          upsertSection({ ...s, notes });
        }}
      />

      <EditSectionModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        sections={sections}
        section={activeSection}
        onSave={(updated) => upsertSection(updated)}
        onDelete={(id) => deleteSection(id)}
      />
    </div>
  );
}

