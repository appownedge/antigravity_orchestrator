const path = require('path');
const { parseStatusYaml, getWorkspaces, getActiveFeatures, getBlockedBranches } = require('./yamlParser');
const { parseDirectory, parseMarkdown } = require('./markdownParser');

/**
 * Build the complete graph from the knowledge vault
 */
function buildGraph(knowledgePath) {
    const nodes = [];
    const edges = [];

    // Parse status.yaml
    const statusData = parseStatusYaml(knowledgePath);
    const workspaces = getWorkspaces(statusData);
    const activeFeatures = getActiveFeatures(statusData);
    const blockedBranches = getBlockedBranches(statusData);

    // Create workspace nodes
    workspaces.forEach(ws => {
        const vaultId = (ws.name || '').toLowerCase();
        nodes.push({
            id: `ws-${ws.name}`,
            type: 'workspace',
            data: {
                label: ws.name,
                vaultId,
                ecosystem: ws.ecosystem,
                contractVersion: ws.contract_version,
                activeFeatures: ws.active_features || [],
                locked: false, // Will be determined by lane logic
                lane: null,
                path: `workspaces/${vaultId}.md`
            }
        });
    });

    // Parse features
    const featuresPath = path.join(knowledgePath, 'features');
    const features = parseDirectory(featuresPath);

    features.forEach(feature => {
        const featureId = feature.filename.replace('.md', '');
        const metadata = feature.inlineMetadata;

        // Determine lane from content
        let lane = null;
        if (metadata['Execution Lane']) {
            const laneText = metadata['Execution Lane'].toLowerCase();
            if (laneText.includes('green')) lane = 'green';
            else if (laneText.includes('amber')) lane = 'amber';
            else if (laneText.includes('red')) lane = 'red';
        }

        nodes.push({
            id: `feat-${featureId}`,
            type: 'feature',
            data: {
                label: featureId,
                status: metadata['Status'] || 'unknown',
                lane: lane,
                contractLevel: metadata['Contract Level'] || 'unknown',
                locked: false,
                path: `features/${feature.filename}`
            }
        });

        // Create edges from workspaces to features
        workspaces.forEach(ws => {
            if ((ws.active_features || []).includes(featureId)) {
                edges.push({
                    id: `edge-ws-${ws.name}-${featureId}`,
                    source: `ws-${ws.name}`,
                    target: `feat-${featureId}`,
                    type: 'has-feature'
                });
            }
        });
    });

    // Parse ideation branches
    const ideationPath = path.join(knowledgePath, 'ideation');
    const ideations = parseDirectory(ideationPath);

    ideations.forEach(ideation => {
        const branchId = ideation.filename.replace('.md', '');
        const metadata = ideation.inlineMetadata;

        // Check if blocked
        const isBlocked = blockedBranches.some(b => b.branch === branchId);

        nodes.push({
            id: `idea-${branchId}`,
            type: 'ideation',
            data: {
                label: branchId,
                status: metadata['Status'] || 'active',
                locked: isBlocked,
                lane: metadata['Execution Lane'] ? extractLane(metadata['Execution Lane']) : null,
                path: `ideation/${ideation.filename}`
            }
        });

        // Find linked feature from content
        const linkedFeatureMatch = ideation.content.match(/\[FEAT-(\d+)\]/);
        if (linkedFeatureMatch) {
            const linkedFeatureId = `FEAT-${linkedFeatureMatch[1]}`;
            edges.push({
                id: `edge-idea-${branchId}-${linkedFeatureId}`,
                source: `idea-${branchId}`,
                target: `feat-${linkedFeatureId}`,
                type: 'implements'
            });
        }
    });

    return { nodes, edges };
}

function extractLane(laneText) {
    const lower = laneText.toLowerCase();
    if (lower.includes('green')) return 'green';
    if (lower.includes('amber')) return 'amber';
    if (lower.includes('red')) return 'red';
    return null;
}

module.exports = {
    buildGraph
};
