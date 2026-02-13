/**
 * AI Orchestrator Service
 * Routes section planning requests to the appropriate AI model
 * and returns structured build plans with model assignments.
 */

const fs = require('fs');
const path = require('path');

// Load prompt template
const PROMPT_TEMPLATE = fs.readFileSync(
    path.join(__dirname, '../prompts/sectionPlanner.txt'),
    'utf8'
);

// Model routing map: internal model IDs → provider configs
const MODEL_PROVIDERS = {
    'gemini-flash': { provider: 'gemini', model: 'gemini-2.0-flash' },
    'gemini-pro': { provider: 'gemini', model: 'gemini-2.0-pro' },
    'chatgpt-codex': { provider: 'openai', model: 'gpt-4o' },
    'claude-sonnet': { provider: 'anthropic', model: 'claude-sonnet-4-5-20250929' },
    'claude-sonnet-thinking': { provider: 'anthropic', model: 'claude-sonnet-4-5-20250929' },
    'claude-opus-thinking': { provider: 'anthropic', model: 'claude-opus-4-6' },
};

// Select which provider to use for build plan generation.
// Prefer Gemini Flash (fast + cheap) for this meta-task,
// falling back to Anthropic or OpenAI if Gemini key not set.
function selectGenerationProvider() {
    if (process.env.GEMINI_API_KEY) return 'gemini';
    if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
    if (process.env.OPENAI_API_KEY) return 'openai';
    return null;
}

function buildPrompt(section, allSections) {
    const doneMeans = Array.isArray(section.doneMeans)
        ? section.doneMeans.map(d => `  - ${d}`).join('\n')
        : '  - (not specified)';

    const paths = Array.isArray(section.paths)
        ? section.paths.join(', ')
        : '(not specified)';

    const dependsOn = Array.isArray(section.dependsOn) && section.dependsOn.length > 0
        ? section.dependsOn.join(', ')
        : 'none';

    const sectionsContext = allSections
        .filter(s => s.id !== section.id)
        .map(s => `  - ${s.name} (${s.status}): ${s.whatItIs || ''}`)
        .join('\n');

    return PROMPT_TEMPLATE
        .replace('{{sectionName}}', section.name)
        .replace('{{sectionDescription}}', section.whatItIs || '')
        .replace('{{paths}}', paths)
        .replace('{{dependsOn}}', dependsOn)
        .replace('{{doneMeans}}', doneMeans)
        .replace('{{allSections}}', sectionsContext || '  (no other sections)');
}

async function callGemini(prompt) {
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const result = await model.generateContent(prompt);
    return result.response.text();
}

async function callAnthropic(prompt) {
    const Anthropic = require('@anthropic-ai/sdk');
    const client = new Anthropic.default({ apiKey: process.env.ANTHROPIC_API_KEY });
    const message = await client.messages.create({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 2048,
        messages: [{ role: 'user', content: prompt }],
    });
    return message.content[0].text;
}

async function callOpenAI(prompt) {
    const OpenAI = require('openai');
    const client = new OpenAI.default({ apiKey: process.env.OPENAI_API_KEY });
    const completion = await client.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 2048,
    });
    return completion.choices[0].message.content;
}

function parseAIResponse(raw) {
    // Strip markdown code blocks if present
    let cleaned = raw.trim();
    if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    }
    return JSON.parse(cleaned);
}

/**
 * Generate a build plan for a section using real AI
 * @param {Object} section - The WorkspaceSection to plan
 * @param {Array} allSections - All sections for context
 * @returns {Object} Structured build plan with steps, prompts, and model assignments
 */
async function generateBuildPlan(section, allSections) {
    const provider = selectGenerationProvider();

    if (!provider) {
        throw new Error('No AI API keys configured. Set ANTHROPIC_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY in .env');
    }

    const prompt = buildPrompt(section, allSections);

    let rawResponse;
    switch (provider) {
        case 'anthropic':
            rawResponse = await callAnthropic(prompt);
            break;
        case 'gemini':
            rawResponse = await callGemini(prompt);
            break;
        case 'openai':
            rawResponse = await callOpenAI(prompt);
            break;
        default:
            throw new Error(`Unknown provider: ${provider}`);
    }

    const parsed = parseAIResponse(rawResponse);

    // Normalize to expected shape
    return {
        sectionId: section.id,
        recommendedModel: parsed.recommendedModel || 'claude-sonnet',
        reasoning: parsed.reasoning || '',
        steps: (parsed.steps || []).map((s, i) => ({
            id: s.id || String(i + 1),
            description: s.description,
            status: 'planned',
            assignedModel: s.assignedModel || 'claude-sonnet',
        })),
        prompts: parsed.prompts || [],
        canWorkInParallel: parsed.parallelSections || [],
        generatedBy: provider,
        generatedAt: new Date().toISOString(),
    };
}

module.exports = { generateBuildPlan };
