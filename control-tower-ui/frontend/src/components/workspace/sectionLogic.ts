import type { WorkspaceSection } from '../../api/controlTowerApi';

function normalizePrefix(input: string) {
  return input
    .trim()
    .replace(/^[./]+/, '')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
}

function isPrefixMatch(a: string, b: string) {
  if (!a || !b) return false;
  if (a === b) return true;
  return a.startsWith(b + '/') || b.startsWith(a + '/');
}

function hasPathOverlap(aPaths: string[], bPaths: string[]) {
  const a = (aPaths || []).map(normalizePrefix).filter(Boolean);
  const b = (bPaths || []).map(normalizePrefix).filter(Boolean);
  for (const ap of a) {
    for (const bp of b) {
      if (isPrefixMatch(ap, bp)) return true;
    }
  }
  return false;
}

function depends(a: WorkspaceSection, b: WorkspaceSection) {
  return (a.dependsOn || []).includes(b.id);
}

export function computeWorkspaceHealth(sections: WorkspaceSection[]) {
  const anyBlocked = sections.some((s) => s.status === 'blocked');
  if (anyBlocked) return 'red' as const;
  const anyInProgress = sections.some((s) => s.status === 'in_progress');
  if (anyInProgress) return 'amber' as const;
  return 'green' as const;
}

export function computeParallelPlan(sections: WorkspaceSection[]) {
  const safePairs: { a: string; b: string }[] = [];
  const riskyPairs: { a: string; b: string; reasons: string[] }[] = [];

  for (let i = 0; i < sections.length; i++) {
    for (let j = i + 1; j < sections.length; j++) {
      const a = sections[i]!;
      const b = sections[j]!;

      const reasons: string[] = [];
      if (depends(a, b) || depends(b, a)) reasons.push('One depends on the other');
      if (hasPathOverlap(a.paths, b.paths)) reasons.push('They touch the same files/folders');

      if (reasons.length === 0) safePairs.push({ a: a.id, b: b.id });
      else riskyPairs.push({ a: a.id, b: b.id, reasons });
    }
  }

  return { safePairs, riskyPairs };
}

export function safePartnersFor(sections: WorkspaceSection[], sectionId: string) {
  const section = sections.find((s) => s.id === sectionId);
  if (!section) return [];

  const partners: string[] = [];
  for (const other of sections) {
    if (other.id === sectionId) continue;
    const reasons: string[] = [];
    if ((section.dependsOn || []).includes(other.id) || (other.dependsOn || []).includes(sectionId)) {
      reasons.push('dependency');
    }
    if (hasPathOverlap(section.paths, other.paths)) reasons.push('overlap');
    if (reasons.length === 0) partners.push(other.id);
  }
  return partners;
}

