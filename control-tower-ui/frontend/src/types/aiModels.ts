export type AIModel =
  | 'gemini-flash'
  | 'gemini-pro'
  | 'chatgpt-codex'
  | 'claude-sonnet'
  | 'claude-sonnet-thinking'
  | 'claude-opus-thinking';

export interface AIModelConfig {
  id: AIModel;
  name: string;
  icon: string;
  color: string;
  strengths: string[];
  bestFor: string;
}

export interface AIPromptTemplate {
  model: AIModel;
  label: string;
  prompt: string;
}

export interface SectionBuildPlan {
  sectionId: string;
  steps: BuildStep[];
  recommendedModel: AIModel;
  prompts: AIPromptTemplate[];
  canWorkInParallel?: string[];
}

export interface BuildStep {
  id: string;
  description: string;
  status: 'completed' | 'in-progress' | 'planned';
  assignedModel?: AIModel;
}

export const AI_MODELS: Record<AIModel, AIModelConfig> = {
  'gemini-flash': {
    id: 'gemini-flash',
    name: 'Gemini 3 Flash',
    icon: '⚡',
    color: '#4285F4',
    strengths: ['Fast generation', 'Quick tasks', 'Simple components'],
    bestFor: 'Rapid prototyping and straightforward implementations',
  },
  'gemini-pro': {
    id: 'gemini-pro',
    name: 'Gemini 3 Pro',
    icon: '🧠',
    color: '#34A853',
    strengths: ['Complex logic', 'State management', 'Algorithms'],
    bestFor: 'Business logic and sophisticated features',
  },
  'chatgpt-codex': {
    id: 'chatgpt-codex',
    name: 'ChatGPT 5.2 Codex',
    icon: '💻',
    color: '#10A37F',
    strengths: ['Clean code', 'Best practices', 'Refactoring'],
    bestFor: 'High-quality implementations and code optimization',
  },
  'claude-sonnet': {
    id: 'claude-sonnet',
    name: 'Claude Sonnet 4.5',
    icon: '🎯',
    color: '#C9A962',
    strengths: ['Balanced tasks', 'Integration', 'General development'],
    bestFor: 'Versatile development and component integration',
  },
  'claude-sonnet-thinking': {
    id: 'claude-sonnet-thinking',
    name: 'Claude Sonnet 4.5 Thinking',
    icon: '🤔',
    color: '#D4AF37',
    strengths: ['Problem solving', 'Debugging', 'Architecture decisions'],
    bestFor: 'Complex problems requiring deep reasoning',
  },
  'claude-opus-thinking': {
    id: 'claude-opus-thinking',
    name: 'Claude Opus 4.5 Thinking',
    icon: '👑',
    color: '#FFD700',
    strengths: ['System design', 'Critical decisions', 'Optimization'],
    bestFor: 'Architectural decisions and system-wide planning',
  },
};

// Helper to generate context-aware prompts
export function generatePromptForSection(
  sectionName: string,
  sectionDescription: string,
  model: AIModel,
  taskType: 'implement' | 'review' | 'test' | 'optimize'
): string {
  const templates = {
    'gemini-flash': {
      implement: `Generate the ${sectionName} feature. Requirements: ${sectionDescription}. Use React + TypeScript + TailwindCSS. Keep it simple and fast.`,
      review: `Quick review of ${sectionName}: Check for obvious bugs and ensure it matches requirements.`,
      test: `Create basic unit tests for ${sectionName} covering main functionality.`,
      optimize: `Optimize ${sectionName} for faster rendering and better performance.`,
    },
    'gemini-pro': {
      implement: `Implement ${sectionName} with robust business logic. ${sectionDescription}. Consider edge cases, state management, and data flow.`,
      review: `Deep code review of ${sectionName}: Analyze logic, state handling, and potential issues.`,
      test: `Create comprehensive test suite for ${sectionName} including edge cases and integration tests.`,
      optimize: `Analyze and optimize ${sectionName} for complex scenarios and high load.`,
    },
    'chatgpt-codex': {
      implement: `Create production-ready ${sectionName} following best practices. ${sectionDescription}. Use clean architecture, proper types, and maintainable code.`,
      review: `Code quality review for ${sectionName}: Check TypeScript types, error handling, code organization, and best practices.`,
      test: `Write high-quality tests for ${sectionName} with good coverage and clear assertions.`,
      optimize: `Refactor ${sectionName} for better code quality, readability, and maintainability.`,
    },
    'claude-sonnet': {
      implement: `Build ${sectionName} and integrate with existing system. ${sectionDescription}. Ensure compatibility with current architecture.`,
      review: `Review ${sectionName} integration: Check compatibility, data flow, and component communication.`,
      test: `Create integration tests for ${sectionName} verifying it works with the rest of the system.`,
      optimize: `Balance ${sectionName} for both performance and maintainability.`,
    },
    'claude-sonnet-thinking': {
      implement: `Design and implement ${sectionName} with careful consideration of requirements. ${sectionDescription}. Think through edge cases, error scenarios, and user experience.`,
      review: `Critical analysis of ${sectionName}: Identify potential issues, security concerns, and architectural problems.`,
      test: `Design comprehensive testing strategy for ${sectionName} including edge cases and failure modes.`,
      optimize: `Deep optimization of ${sectionName}: Analyze bottlenecks, memory usage, and algorithmic complexity.`,
    },
    'claude-opus-thinking': {
      implement: `Architect ${sectionName} as part of the larger system. ${sectionDescription}. Consider scalability, security, maintainability, and long-term implications.`,
      review: `Architectural review of ${sectionName}: Evaluate system design, scalability, security, and alignment with project goals.`,
      test: `Design enterprise-grade testing strategy for ${sectionName} covering all scenarios and failure modes.`,
      optimize: `System-level optimization of ${sectionName}: Consider performance, scalability, resource usage, and cost implications.`,
    },
  };

  return templates[model][taskType];
}
