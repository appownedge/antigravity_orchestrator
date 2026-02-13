import { useMemo, useState } from 'react';
import { X, MessageSquare, Copy, Check } from 'lucide-react';
import type { WorkspaceSection } from '../../api/controlTowerApi';

function buildPrompt(section: WorkspaceSection, workspaceName: string) {
  const done = (section.doneMeans || []).map((d) => `- ${d}`).join('\n');
  const paths = (section.paths || []).map((p) => `- ${p}`).join('\n');
  const deps = (section.dependsOn || []).length ? section.dependsOn.map((d) => `- ${d}`).join('\n') : '- (none)';

  return `You are an elite software engineer helping a non-coder build an app fast and safely.

Workspace: ${workspaceName}
Section: ${section.name}
Risk: ${section.risk.toUpperCase()}
Current status: ${section.status}

What this section is:
${section.whatItIs || '(not set)'}

Where it lives (paths in the codebase):
${paths || '- (not set)'}

Dependencies (must be done first):
${deps}

DONE MEANS (acceptance checklist):
${done || '- (not set)'}

TASK:
1) Ask me up to 5 short questions to clarify what I want.
2) Then produce a single “Prompt Pack” I can paste into Antigravity/Codex/CloudCode to implement this section.

Prompt Pack MUST include:
- goal (1 sentence)
- exact steps (bullet list)
- what NOT to touch (to avoid collisions)
- acceptance checks (how I can tell it worked)
- risks + safety checks (plain English)

Important: Keep it simple (explain like I’m 16).`;
}

export function SectionDiscussModal(props: {
  open: boolean;
  onClose: () => void;
  workspaceName: string;
  section: WorkspaceSection | null;
  onSaveNotes: (sectionId: string, notes: string) => void;
}) {
  const { open, onClose, workspaceName, section, onSaveNotes } = props;
  const [copied, setCopied] = useState(false);
  const [notes, setNotes] = useState(section?.notes || '');

  const prompt = useMemo(() => {
    if (!section) return '';
    return buildPrompt(section, workspaceName);
  }, [section, workspaceName]);

  if (!open || !section) return null;

  async function handleCopy() {
    setCopied(false);
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function handleSave() {
    if (!section) return;
    onSaveNotes(section.id, notes);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[2100] bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <MessageSquare className="text-blue-300" size={18} />
            <h3 className="font-bold text-slate-100">Discuss: {section.name}</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-800 text-slate-400">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-200">Your notes (optional)</div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Write what you want here in plain English..."
                className="w-full h-[160px] text-xs bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-200"
              />
              <button
                onClick={handleSave}
                className="px-3 py-2 rounded-lg bg-slate-950 text-white text-xs font-bold hover:bg-black"
              >
                Save Notes
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-200">Prompt Pack</div>
                <button
                  onClick={handleCopy}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <textarea
                readOnly
                value={prompt}
                className="w-full h-[160px] text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-200"
              />
              <div className="text-[10px] text-slate-500">
                Paste this into Antigravity/Codex/CloudCode, then bring the results back and press “Update Progress”.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
