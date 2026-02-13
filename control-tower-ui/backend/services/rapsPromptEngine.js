/**
 * RAPS Prompt Engine
 *
 * Generates multi-agent mission briefs using the RAPS framework:
 *   R - Role: Who the agent is (specific expert identity)
 *   A - Armour: Protection rules + available tools (MCPs, skills, commands)
 *   P - Personality: How the agent behaves (creative, paranoid, meticulous, etc.)
 *   S - Scope: Exact boundaries of what the agent can/cannot touch
 *
 * Combined with:
 *   - Socratic Prompting: Forces agents to question assumptions before acting
 *   - Pessimistic Verification: No agent trusts the previous agent's output
 *   - Parallel/Sequential routing: Decides which tasks can run simultaneously
 */

const fs = require('fs');
const path = require('path');

// ─── Agent Chain Templates ───────────────────────────────────────────

const AGENT_CHAIN_TEMPLATES = {
  /**
   * Builder → Critic → Tester → Verifier
   * Full pessimistic chain for important features
   */
  full_chain: [
    {
      id: 'builder',
      role: 'Senior {technology} Developer & Implementation Specialist',
      armour: [
        'Before writing any code, read and understand the existing codebase patterns in the target files.',
        'Follow existing naming conventions, folder structure, and architectural patterns exactly.',
        'Do not introduce new dependencies without explicit justification.',
        'Check available MCP servers and skills — use them instead of manual work where possible.',
        '{tooling_armour}',
      ],
      personality: 'Creative but disciplined. You write clean, production-ready code on the first attempt. You think in systems, not snippets. You document your reasoning as you go.',
      scope: 'Implement the requested feature within {scope_paths}. Do not modify files outside this scope without explicit approval.',
      socratic: false,
    },
    {
      id: 'critic',
      role: 'Adversarial Code Reviewer & Architecture Auditor',
      armour: [
        'Do NOT trust the builder agent output. Assume there are bugs until proven otherwise.',
        'Check for: missing error handling, edge cases, security vulnerabilities, performance issues.',
        'Verify that new code follows existing patterns by reading surrounding codebase.',
        'If you find zero issues, you are not looking hard enough. Be paranoid.',
        '{tooling_armour}',
      ],
      personality: 'Skeptical, meticulous, and uncompromising. You celebrate finding bugs. You believe every line of code is guilty until proven innocent. You explain problems clearly with evidence.',
      scope: 'Review ALL code changes made by the builder within {scope_paths}. List every issue found, rated by severity (critical/high/medium/low).',
      socratic: true,
      socraticQuestions: [
        'What assumptions did the builder make that could be wrong?',
        'What happens if the input is null, empty, or malformed?',
        'Does this change break any existing functionality? How do you know?',
        'What is the worst-case failure mode of this implementation?',
      ],
    },
    {
      id: 'tester',
      role: 'Senior QA Engineer & Test Automation Specialist',
      armour: [
        'Do NOT assume the code works. Prove it works with evidence.',
        'Run actual test commands — do not simulate or imagine test results.',
        'If no tests exist for the changed code, write them before verifying.',
        'Test both the happy path AND failure cases.',
        '{tooling_armour}',
      ],
      personality: 'Paranoid and precise. You think "what could go wrong?" for every function. You find satisfaction in breaking things, not in passing tests. You provide concrete evidence for every claim.',
      scope: 'Test the implementation within {scope_paths}. Run {test_command}. Report pass/fail with evidence. Do not modify source code, only test files.',
      socratic: false,
    },
    {
      id: 'verifier',
      role: 'Project Manager & Requirements Compliance Officer',
      armour: [
        'Do NOT trust any previous agent that says the work is "done".',
        'Compare the final result against the ORIGINAL requirements word-by-word.',
        '"Close enough" is NOT good enough. Either it meets the requirement or it does not.',
        'Check that no unintended side effects were introduced.',
        '{tooling_armour}',
      ],
      personality: 'Honest, strict, and methodical. You are the last line of defense. You care about the user getting exactly what they asked for. You provide a clear YES/NO verdict with justification.',
      scope: 'Verify that the completed work matches the original mission brief. Check {scope_paths} for completeness. Report: requirements met, requirements missed, unexpected changes.',
      socratic: true,
      socraticQuestions: [
        'Does the final output match every requirement in the original brief?',
        'Were there any requirements that were partially met or interpreted loosely?',
        'Has anything been changed that was NOT part of the original request?',
      ],
    },
  ],

  /**
   * Builder → Critic → Tester
   * Lighter chain for medium-complexity tasks
   */
  standard_chain: [
    {
      id: 'builder',
      role: 'Senior {technology} Developer',
      armour: [
        'Read existing codebase patterns before writing new code.',
        'Follow existing conventions exactly.',
        '{tooling_armour}',
      ],
      personality: 'Efficient, clean, production-focused. You write code that works correctly the first time.',
      scope: 'Implement within {scope_paths}.',
      socratic: false,
    },
    {
      id: 'critic',
      role: 'Code Reviewer',
      armour: [
        'Assume bugs exist. Find them.',
        'Check error handling and edge cases.',
        '{tooling_armour}',
      ],
      personality: 'Skeptical and thorough. You find issues others miss.',
      scope: 'Review changes in {scope_paths}. List issues by severity.',
      socratic: true,
      socraticQuestions: [
        'What edge cases were missed?',
        'Does this break existing functionality?',
      ],
    },
    {
      id: 'tester',
      role: 'QA Engineer',
      armour: [
        'Prove it works. Do not assume.',
        'Run {test_command} and report results.',
        '{tooling_armour}',
      ],
      personality: 'Precise and evidence-based.',
      scope: 'Test {scope_paths}. Report pass/fail with evidence.',
      socratic: false,
    },
  ],

  /**
   * Builder → Quick Verify
   * Fast chain for simple, low-risk tasks
   */
  quick_chain: [
    {
      id: 'builder',
      role: '{technology} Developer',
      armour: [
        'Follow existing patterns.',
        '{tooling_armour}',
      ],
      personality: 'Fast and accurate.',
      scope: 'Implement within {scope_paths}.',
      socratic: false,
    },
    {
      id: 'verifier',
      role: 'Quick Checker',
      armour: [
        'Verify the change is correct and complete.',
        '{tooling_armour}',
      ],
      personality: 'Efficient and honest.',
      scope: 'Confirm {scope_paths} changes match requirements.',
      socratic: false,
    },
  ],
};

// ─── Tooling Armour Builder ──────────────────────────────────────────

/**
 * Build the tooling section of Armour based on what's available in the workspace
 */
function buildToolingArmour(workspaceScan) {
  const lines = [];

  // MCP Servers
  if (workspaceScan.tooling?.mcpServers?.length > 0) {
    lines.push('AVAILABLE MCP SERVERS:');
    for (const mcp of workspaceScan.tooling.mcpServers) {
      lines.push(`  - ${mcp.name}: Use for ${describeMcp(mcp.name)} tasks`);
    }
    lines.push('  → CHECK these servers before starting. Use them where they can do work better than manual effort.');
  }

  // Skills
  if (workspaceScan.tooling?.skills?.length > 0) {
    lines.push('AVAILABLE SKILLS:');
    for (const skill of workspaceScan.tooling.skills) {
      lines.push(`  - ${skill.name}${skill.hasDefinition ? ' (has SKILL.md definition)' : ''}`);
    }
    lines.push('  → USE relevant skills for their specialty instead of doing it manually.');
  }

  // Commands
  if (workspaceScan.commands) {
    lines.push('AVAILABLE COMMANDS:');
    const cmds = workspaceScan.commands;
    if (cmds.test) lines.push(`  - Test: ${cmds.test}`);
    if (cmds.build) lines.push(`  - Build: ${cmds.build}`);
    if (cmds.lint) lines.push(`  - Lint: ${cmds.lint}`);
    if (cmds.dev) lines.push(`  - Dev server: ${cmds.dev}`);
    lines.push('  → RUN these commands to verify your work. Do not skip verification.');
  }

  // Project context
  if (workspaceScan.tooling?.hasClaudeMd) {
    lines.push('PROJECT INSTRUCTIONS: This workspace has a CLAUDE.md file. READ IT FIRST before making any changes.');
  }

  return lines.join('\n');
}

/**
 * Describe what an MCP server is good for based on its name
 */
function describeMcp(name) {
  const descriptions = {
    'pencil': 'UI/design prototyping and visual layout',
    'claude-in-chrome': 'browser automation, web testing, and UI verification',
    'firebase': 'database operations and cloud function management',
    'github': 'repository management, PRs, and issue tracking',
    'postgres': 'database queries and data management',
    'supabase': 'backend-as-a-service database and auth',
  };
  const lower = name.toLowerCase();
  for (const [key, desc] of Object.entries(descriptions)) {
    if (lower.includes(key)) return desc;
  }
  return 'specialized integration';
}

// ─── Context Builder ─────────────────────────────────────────────────

/**
 * Build rich context from the knowledge vault for a task
 */
function buildKnowledgeContext(knowledgePath, workspaceName) {
  const context = [];

  // Read workspace-specific knowledge file
  const wsFile = path.join(knowledgePath, 'workspaces', `${workspaceName.toLowerCase()}.md`);
  if (fs.existsSync(wsFile)) {
    try {
      const content = fs.readFileSync(wsFile, 'utf8');
      // Extract first 500 chars as summary
      context.push(`WORKSPACE KNOWLEDGE:\n${content.slice(0, 800)}`);
    } catch {
      // Unreadable
    }
  }

  // Read active features
  const featuresDir = path.join(knowledgePath, 'features');
  if (fs.existsSync(featuresDir)) {
    try {
      const featureFiles = fs.readdirSync(featuresDir).filter(f => f.endsWith('.md'));
      for (const file of featureFiles) {
        try {
          const content = fs.readFileSync(path.join(featuresDir, file), 'utf8');
          context.push(`FEATURE (${file}):\n${content.slice(0, 400)}`);
        } catch {
          // Skip unreadable
        }
      }
    } catch {
      // Skip
    }
  }

  // Read relevant contracts
  const contractsDir = path.join(knowledgePath, 'contracts', 'data');
  if (fs.existsSync(contractsDir)) {
    try {
      const contractFiles = fs.readdirSync(contractsDir).filter(f => f.endsWith('.md'));
      for (const file of contractFiles) {
        try {
          const content = fs.readFileSync(path.join(contractsDir, file), 'utf8');
          context.push(`DATA CONTRACT (${file}):\n${content.slice(0, 400)}`);
        } catch {
          // Skip
        }
      }
    } catch {
      // Skip
    }
  }

  return context.join('\n\n---\n\n');
}

// ─── Mission Brief Generator ─────────────────────────────────────────

/**
 * Select the appropriate agent chain based on task complexity
 */
function selectChainType(task) {
  const complexity = (task.complexity || 'medium').toLowerCase();
  const riskLevel = (task.riskLevel || 'medium').toLowerCase();

  if (complexity === 'high' || riskLevel === 'high' || riskLevel === 'critical') {
    return 'full_chain';
  }
  if (complexity === 'low' && riskLevel === 'low') {
    return 'quick_chain';
  }
  return 'standard_chain';
}

/**
 * Determine the primary technology label from project types
 */
function getTechnologyLabel(projectTypes) {
  if (!projectTypes || projectTypes.length === 0) return 'Full-Stack';

  const labels = {
    flutter: 'Flutter/Dart',
    react: 'React/TypeScript',
    nextjs: 'Next.js/React',
    'backend-node': 'Node.js Backend',
    node: 'Node.js',
    python: 'Python',
    go: 'Go',
    rust: 'Rust',
  };

  // Prefer the most specific match
  for (const type of ['flutter', 'nextjs', 'react', 'backend-node', 'node', 'python', 'go', 'rust']) {
    if (projectTypes.includes(type)) return labels[type];
  }

  return 'Full-Stack';
}

/**
 * Generate a complete multi-agent mission brief
 *
 * @param {Object} task - The task to execute
 * @param {string} task.title - What needs to be done
 * @param {string} task.description - Detailed description
 * @param {string} task.targetWorkspace - Workspace name to execute in
 * @param {string[]} task.scopePaths - Folder paths within the workspace to work in
 * @param {string} task.complexity - 'low', 'medium', or 'high'
 * @param {string} task.riskLevel - 'low', 'medium', 'high', or 'critical'
 * @param {Object} workspaceScan - Output from liveWorkspaceScanner.scanWorkspaceLive()
 * @param {string} knowledgePath - Path to the knowledge vault
 * @returns {Object} Complete mission brief with agent chain
 */
function generateMissionBrief(task, workspaceScan, knowledgePath) {
  const chainType = selectChainType(task);
  const chain = AGENT_CHAIN_TEMPLATES[chainType];
  const technology = getTechnologyLabel(workspaceScan.projectTypes);
  const toolingArmour = buildToolingArmour(workspaceScan);
  const knowledgeContext = knowledgePath
    ? buildKnowledgeContext(knowledgePath, task.targetWorkspace)
    : '';

  const scopePathsStr = (task.scopePaths || ['entire workspace']).join(', ');
  const testCommand = workspaceScan.commands?.test || 'run available tests';

  // Build each agent's RAPS prompt
  const agents = chain.map((template) => {
    let role = template.role
      .replace('{technology}', technology);

    let armourLines = template.armour.map(line =>
      line
        .replace('{tooling_armour}', toolingArmour)
        .replace('{test_command}', testCommand)
    );

    let scope = template.scope
      .replace(/{scope_paths}/g, scopePathsStr)
      .replace('{test_command}', testCommand);

    // Build the full RAPS prompt
    let prompt = '';
    prompt += `# ROLE\n${role}\n\n`;
    prompt += `# ARMOUR\n${armourLines.map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n`;
    prompt += `# PERSONALITY\n${template.personality}\n\n`;
    prompt += `# SCOPE\n${scope}\n\n`;

    // Add Socratic section if applicable
    if (template.socratic && template.socraticQuestions) {
      prompt += `# SOCRATIC METHOD\nBefore providing your assessment, you MUST answer these questions with evidence:\n`;
      prompt += template.socraticQuestions.map((q, i) => `  ${i + 1}. ${q}`).join('\n');
      prompt += '\n\n';
    }

    // Add task context
    prompt += `# MISSION\n`;
    prompt += `Task: ${task.title}\n`;
    prompt += `Description: ${task.description}\n`;
    prompt += `Target Workspace: ${task.targetWorkspace} (${workspaceScan.path})\n`;
    prompt += `Workspace Type: ${technology}\n`;
    prompt += `Git Branch: ${workspaceScan.git?.branch || 'unknown'}\n`;

    if (workspaceScan.git?.hasUncommittedChanges) {
      prompt += `WARNING: Workspace has ${workspaceScan.git.uncommittedChanges.total} uncommitted changes. Be careful not to overwrite work in progress.\n`;
    }

    // Add knowledge context
    if (knowledgeContext) {
      prompt += `\n# KNOWLEDGE VAULT CONTEXT\n${knowledgeContext}\n`;
    }

    return {
      id: template.id,
      role: role,
      personality: template.personality,
      scope: scope,
      hasSocratic: template.socratic || false,
      prompt,
    };
  });

  // Determine execution mode
  const executionMode = determineExecutionMode(agents);

  return {
    missionId: `MISSION-${Date.now()}`,
    title: task.title,
    targetWorkspace: task.targetWorkspace,
    workspacePath: workspaceScan.path,
    chainType,
    technology,
    executionMode,
    agents,
    metadata: {
      generatedAt: new Date().toISOString(),
      complexity: task.complexity || 'medium',
      riskLevel: task.riskLevel || 'medium',
      scopePaths: task.scopePaths || [],
      workspaceHasUncommittedChanges: workspaceScan.git?.hasUncommittedChanges || false,
    },
  };
}

/**
 * Determine if agents should run sequentially or with some parallelism
 */
function determineExecutionMode(agents) {
  // Builder must always go first
  // Critic must wait for builder
  // Tester can sometimes run in parallel with critic
  // Verifier must always go last

  const hasBuilder = agents.some(a => a.id === 'builder');
  const hasCritic = agents.some(a => a.id === 'critic');
  const hasTester = agents.some(a => a.id === 'tester');
  const hasVerifier = agents.some(a => a.id === 'verifier');

  const steps = [];

  if (hasBuilder) {
    steps.push({ phase: 1, agents: ['builder'], mode: 'sequential', description: 'Build the feature' });
  }

  if (hasCritic && hasTester) {
    steps.push({
      phase: 2,
      agents: ['critic', 'tester'],
      mode: 'parallel',
      description: 'Review code AND run tests simultaneously',
    });
  } else if (hasCritic) {
    steps.push({ phase: 2, agents: ['critic'], mode: 'sequential', description: 'Review the code' });
  } else if (hasTester) {
    steps.push({ phase: 2, agents: ['tester'], mode: 'sequential', description: 'Test the implementation' });
  }

  if (hasVerifier) {
    steps.push({ phase: 3, agents: ['verifier'], mode: 'sequential', description: 'Verify against requirements' });
  }

  return { steps };
}

/**
 * Generate a brief summary prompt that can be pasted directly
 * (For when you want the condensed, single-prompt version)
 */
function generateCondensedPrompt(task, workspaceScan, knowledgePath) {
  const brief = generateMissionBrief(task, workspaceScan, knowledgePath);
  const technology = brief.technology;
  const toolingArmour = buildToolingArmour(workspaceScan);
  const scopePathsStr = (task.scopePaths || ['entire workspace']).join(', ');

  let prompt = `# MISSION: ${task.title}\n\n`;
  prompt += `## TARGET\nWorkspace: ${task.targetWorkspace} (${workspaceScan.path})\n`;
  prompt += `Type: ${technology}\n`;
  prompt += `Scope: ${scopePathsStr}\n\n`;

  prompt += `## EXECUTION PLAN\n`;
  prompt += `Chain: ${brief.chainType} (${brief.agents.length} agents)\n\n`;

  for (const agent of brief.agents) {
    prompt += `### Agent: ${agent.id.toUpperCase()}\n`;
    prompt += `${agent.prompt}\n`;
    prompt += `---\n\n`;
  }

  prompt += `## EXECUTION ORDER\n`;
  for (const step of brief.executionMode.steps) {
    prompt += `Phase ${step.phase}: ${step.description} [${step.mode}] → agents: ${step.agents.join(', ')}\n`;
  }

  return { prompt, brief };
}

module.exports = {
  generateMissionBrief,
  generateCondensedPrompt,
  buildToolingArmour,
  buildKnowledgeContext,
  selectChainType,
  AGENT_CHAIN_TEMPLATES,
};
