import type { WorkspaceSection } from '../api/controlTowerApi';
import { generateAIPlan } from '../api/controlTowerApi';
import type { AIModel, BuildStep, AIPromptTemplate, SectionBuildPlan } from '../types/aiModels';
import { generatePromptForSection } from '../types/aiModels';

// Determine the best AI model for a section based on its characteristics.
// Philosophy: Gemini Flash/Pro for most work, Claude reserved for complex/critical tasks.
export function recommendModelForSection(section: WorkspaceSection): AIModel {
  const name = section.name.toLowerCase();
  const description = (section.whatItIs || '').toLowerCase();
  const combined = name + ' ' + description;

  // CLAUDE OPUS: Only for the most critical — security, architecture, system design
  if (
    combined.includes('security') ||
    combined.includes('architecture') ||
    combined.includes('system design') ||
    combined.includes('governance')
  ) {
    return 'claude-opus-thinking';
  }

  // CLAUDE SONNET THINKING: Auth and debugging (complex reasoning needed)
  if (
    combined.includes('auth') ||
    combined.includes('debug') ||
    combined.includes('fix') ||
    combined.includes('issue')
  ) {
    return 'claude-sonnet-thinking';
  }

  // CHATGPT CODEX: Refactoring, types, code quality
  if (
    combined.includes('refactor') ||
    combined.includes('types') ||
    combined.includes('clean')
  ) {
    return 'chatgpt-codex';
  }

  // GEMINI PRO: Complex logic, algorithms, state management, integrations
  if (
    combined.includes('algorithm') ||
    combined.includes('logic') ||
    combined.includes('calculation') ||
    combined.includes('state management') ||
    combined.includes('api') ||
    combined.includes('backend') ||
    combined.includes('optimize')
  ) {
    return 'gemini-pro';
  }

  // GEMINI FLASH: Everything else — UI, components, layouts, forms, pages, quick tasks
  return 'gemini-flash';
}

// Generate build steps for a section.
// Gemini Flash handles UI/small tasks; Claude reserved for critical steps only.
export function generateBuildSteps(section: WorkspaceSection): BuildStep[] {
  const name = section.name.toLowerCase();

  if (name.includes('auth') || name.includes('login')) {
    return [
      { id: '1', description: 'Design auth flow & token strategy', status: 'planned', assignedModel: 'claude-sonnet-thinking' },
      { id: '2', description: 'Create login/signup form UI', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '3', description: 'Implement JWT logic & refresh tokens', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '4', description: 'Add protected route guards', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '5', description: 'TypeScript types & error handling', status: 'planned', assignedModel: 'chatgpt-codex' },
    ];
  }

  if (name.includes('dashboard') || name.includes('overview')) {
    return [
      { id: '1', description: 'Create layout & grid structure', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '2', description: 'Build stats cards & widgets', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '3', description: 'Add charts & data visualization', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '4', description: 'Wire up API data & loading states', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '5', description: 'TypeScript types & props', status: 'planned', assignedModel: 'chatgpt-codex' },
    ];
  }

  if (name.includes('api') || name.includes('backend')) {
    return [
      { id: '1', description: 'Define endpoint contracts & types', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '2', description: 'Implement request/response handlers', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '3', description: 'Add error handling & validation', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '4', description: 'TypeScript types & interfaces', status: 'planned', assignedModel: 'chatgpt-codex' },
      { id: '5', description: 'Write API tests', status: 'planned', assignedModel: 'gemini-flash' },
    ];
  }

  if (name.includes('ui') || name.includes('component') || name.includes('page') || name.includes('screen')) {
    return [
      { id: '1', description: 'Build component structure & layout', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '2', description: 'Implement styling & responsive design', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '3', description: 'Add interactions & animations', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '4', description: 'Wire up state & event handlers', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '5', description: 'TypeScript props & types', status: 'planned', assignedModel: 'chatgpt-codex' },
    ];
  }

  if (name.includes('settings') || name.includes('profile') || name.includes('form')) {
    return [
      { id: '1', description: 'Create form layout & inputs', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '2', description: 'Add form validation logic', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '3', description: 'Connect to API/state', status: 'planned', assignedModel: 'gemini-pro' },
      { id: '4', description: 'Error states & feedback UI', status: 'planned', assignedModel: 'gemini-flash' },
      { id: '5', description: 'TypeScript types & validation schema', status: 'planned', assignedModel: 'chatgpt-codex' },
    ];
  }

  // Default: Gemini handles implementation, Claude only if reasoning needed
  return [
    { id: '1', description: 'Create initial structure & scaffolding', status: 'planned', assignedModel: 'gemini-flash' },
    { id: '2', description: 'Implement core functionality', status: 'planned', assignedModel: 'gemini-pro' },
    { id: '3', description: 'Add error handling & edge cases', status: 'planned', assignedModel: 'gemini-pro' },
    { id: '4', description: 'TypeScript types & interfaces', status: 'planned', assignedModel: 'chatgpt-codex' },
    { id: '5', description: 'Test & refine', status: 'planned', assignedModel: 'gemini-flash' },
  ];
}

// Generate AI prompts for a section
export function generatePromptsForSection(section: WorkspaceSection, recommendedModel: AIModel): AIPromptTemplate[] {
  const prompts: AIPromptTemplate[] = [];
  const sectionName = section.name;
  const sectionDesc = section.whatItIs || '';

  // Always include the recommended model with implementation prompt
  prompts.push({
    model: recommendedModel,
    label: 'Primary Implementation',
    prompt: generatePromptForSection(sectionName, sectionDesc, recommendedModel, 'implement'),
  });

  // Add ChatGPT for code quality/types (if not already recommended)
  if (recommendedModel !== 'chatgpt-codex') {
    prompts.push({
      model: 'chatgpt-codex',
      label: 'Code Quality & Types',
      prompt: generatePromptForSection(sectionName, sectionDesc, 'chatgpt-codex', 'review'),
    });
  }

  // Add a thinking model for review (if not already recommended)
  if (recommendedModel !== 'claude-opus-thinking' && recommendedModel !== 'claude-sonnet-thinking') {
    prompts.push({
      model: 'claude-sonnet-thinking',
      label: 'Code Review & Analysis',
      prompt: generatePromptForSection(sectionName, sectionDesc, 'claude-sonnet-thinking', 'review'),
    });
  }

  // Add fast model for quick iterations
  if (recommendedModel !== 'gemini-flash') {
    prompts.push({
      model: 'gemini-flash',
      label: 'Quick Iterations',
      prompt: generatePromptForSection(sectionName, sectionDesc, 'gemini-flash', 'optimize'),
    });
  }

  return prompts;
}

// Detect which sections can be worked on in parallel
export function detectParallelWork(sections: WorkspaceSection[], currentSectionId: string): string[] {
  const parallelWork: string[] = [];
  const currentSection = sections.find(s => s.id === currentSectionId);

  if (!currentSection) return parallelWork;

  // Simple heuristic: sections that are "not_started" or "in_progress" and don't have obvious dependencies
  const currentName = currentSection.name.toLowerCase();

  sections.forEach(section => {
    if (section.id === currentSectionId) return;
    if (section.status === 'done') return;

    const sectionName = section.name.toLowerCase();

    // Check if sections are likely independent
    const isIndependent =
      // UI components are usually independent
      (currentName.includes('ui') && sectionName.includes('ui')) ||
      // Different feature modules
      (!currentName.includes('auth') && !sectionName.includes('auth')) ||
      // Testing can be done in parallel with other testing
      (currentName.includes('test') && sectionName.includes('test'));

    const noDependency =
      // Backend doesn't depend on frontend
      (currentName.includes('frontend') && sectionName.includes('test')) ||
      (currentName.includes('api') && sectionName.includes('ui')) ||
      // Different domains
      (!currentName.includes(sectionName.split(' ')[0]) && !sectionName.includes(currentName.split(' ')[0]));

    if (isIndependent || noDependency) {
      parallelWork.push(section.name);
    }
  });

  return parallelWork.slice(0, 3); // Limit to top 3 suggestions
}

// Generate a complete build plan for a section (local, no AI call)
export function generateSectionBuildPlan(
  section: WorkspaceSection,
  allSections: WorkspaceSection[]
): SectionBuildPlan {
  const recommendedModel = recommendModelForSection(section);
  const steps = generateBuildSteps(section);
  const prompts = generatePromptsForSection(section, recommendedModel);
  const parallelWork = detectParallelWork(allSections, section.id);

  return {
    sectionId: section.id,
    recommendedModel,
    steps,
    prompts,
    canWorkInParallel: parallelWork,
  };
}

// Generate a build plan using real AI via the backend
// Falls back to local generation if the backend call fails
export async function generateSectionBuildPlanFromAI(
  section: WorkspaceSection,
  allSections: WorkspaceSection[],
  workspaceVaultId: string
): Promise<SectionBuildPlan> {
  try {
    const aiPlan = await generateAIPlan(workspaceVaultId, section, allSections);
    return {
      sectionId: aiPlan.sectionId,
      recommendedModel: aiPlan.recommendedModel as AIModel,
      steps: aiPlan.steps.map(s => ({
        ...s,
        assignedModel: s.assignedModel as AIModel,
      })),
      prompts: aiPlan.prompts.map(p => ({
        model: p.model as AIModel,
        label: p.label,
        prompt: p.prompt,
      })),
      canWorkInParallel: aiPlan.canWorkInParallel,
    };
  } catch {
    // Silently fall back to local generation
    return generateSectionBuildPlan(section, allSections);
  }
}
