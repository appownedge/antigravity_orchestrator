import { useMemo, useState } from 'react';
import { X, Sparkles, Copy, Check, FileSearch } from 'lucide-react';
import type { WorkspaceIndexResponse, WorkspaceSection } from '../../api/controlTowerApi';

function makeId(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

function buildClaudePrompt(index: WorkspaceIndexResponse, workspaceName: string) {
  const topFolders = index.index.topFolders.map((f) => `- ${f.name} (${f.count} files)`).join('\n');
  const important = index.index.importantFiles.slice(0, 20).map((f) => `- ${f.path}`).join('\n');
  const sampleFiles = index.index.files.slice(0, 200).map((f) => `- ${f.path}`).join('\n');

  return `You are Claude 4.5 Opus. Your job is to help a non-coder split a codebase into clear “sections” they can work on in parallel without colliding.

Workspace: ${workspaceName}

Here is a lightweight index (not full file contents).

Top folders:
${topFolders || '- (none)'}

Important files:
${important || '- (none)'}

Sample file paths:
${sampleFiles || '- (none)'}

TASK:
Create a section map. A section is something like “Home Screen”, “Progress Screen”, “Background Sync”, “Design System”, “Data Models”, etc.

RULES:
- Output MUST be valid JSON only (no markdown, no backticks).
- Keep it simple and understandable for a 16-year-old.
- Each section MUST include:
  - id (short snake_case)
  - name (human name)
  - status (planned | in_progress | blocked | done) — default planned
  - risk (green | amber | red) — default green
  - whatItIs (1 sentence)
  - paths (array of folder/file prefixes relative to workspace root)
  - dependsOn (array of section ids)
  - doneMeans (array of 3–7 checklist items in plain English)

OUTPUT SHAPE:
{
  "sections": [ ... ]
}

IMPORTANT:
- Prefer fewer, clearer sections (6–14 total).
- Add “Design System / Shared UI” if you see shared components.
- Add “Background / Sync” if you see anything like services, jobs, notifications, sync, etc.
`;
}

export function DiscoverSectionsModal(props: {
  open: boolean;
  onClose: () => void;
  workspaceName: string;
  index: WorkspaceIndexResponse | null;
  onCopyPrompt: () => Promise<void>;
  promptText: string;
  onImportSections: (sections: WorkspaceSection[]) => void;
}) {
  const { open, onClose, workspaceName, index, promptText, onCopyPrompt, onImportSections } = props;
  const [copied, setCopied] = useState(false);
  const [paste, setPaste] = useState('');
  const [error, setError] = useState<string | null>(null);

  const previewPrompt = useMemo(() => {
    if (!index) return promptText;
    return buildClaudePrompt(index, workspaceName);
  }, [index, promptText, workspaceName]);

  if (!open) return null;

  async function handleCopy() {
    setCopied(false);
    await navigator.clipboard.writeText(previewPrompt);
    setCopied(true);
    await onCopyPrompt();
    setTimeout(() => setCopied(false), 1500);
  }

  function handleImport() {
    setError(null);
    try {
      const parsed = JSON.parse(paste);
      const rawSections: any[] = Array.isArray(parsed.sections) ? parsed.sections : [];
      const sections: WorkspaceSection[] = rawSections.map((s) => ({
        id: String(s.id || makeId(s.name || 'section')),
        name: String(s.name || 'Section'),
        status: (s.status || 'planned') as any,
        risk: (s.risk || 'green') as any,
        whatItIs: s.whatItIs ? String(s.whatItIs) : '',
        paths: Array.isArray(s.paths) ? s.paths.map((p: any) => String(p)) : [],
        dependsOn: Array.isArray(s.dependsOn) ? s.dependsOn.map((d: any) => String(d)) : [],
        doneMeans: Array.isArray(s.doneMeans) ? s.doneMeans.map((d: any) => String(d)) : [],
        notes: '',
      }));
      onImportSections(sections);
      onClose();
    } catch (e: any) {
      setError(e.message || 'Could not parse JSON');
    }
  }

  return (
    <div className="fixed inset-0 z-[2000] bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="text-blue-300" size={18} />
            <h3 className="font-bold text-slate-100">Discover Sections (Claude)</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-800 text-slate-400">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 grid grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="text-xs text-slate-400">
              Step 1: Copy this prompt into Claude (via Antigravity). It will return JSON sections.
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 active:scale-[0.99]"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Copied' : 'Copy Prompt'}
              </button>
              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                <FileSearch size={14} /> Uses folder/file index (safe)
              </div>
            </div>
            <textarea
              readOnly
              value={previewPrompt}
              className="w-full h-[360px] text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-200"
            />
          </div>

          <div className="space-y-3">
            <div className="text-xs text-slate-400">
              Step 2: Paste Claude’s JSON output here to import sections.
            </div>
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder='Paste JSON like: {"sections":[...]}'
              className="w-full h-[360px] text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-200"
            />
            {error && <div className="text-xs text-red-300">{error}</div>}
            <div className="flex items-center justify-between">
              <div className="text-[10px] text-slate-500">
                Tip: If Claude includes extra text, ask it to output JSON only.
              </div>
              <button
                onClick={handleImport}
                className="px-3 py-2 rounded-lg bg-slate-950 text-white text-xs font-bold hover:bg-black"
              >
                Import Sections
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
