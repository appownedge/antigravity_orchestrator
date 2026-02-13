const {
    extractWorkspaceMetadata,
    extractFeatureMetadata,
    extractIdeationMetadata
} = require('../parsers/markdownParser');

/**
 * Build graph nodes and edges from parsed knowledge vault data
 */
class GraphBuilder {
    /**
     * Main entry point - build complete graph
     */
    buildGraph(workspaces, features, ideations) {
        const nodes = [];
        const edges = [];
        const nodeMap = new Map(); // For quick lookups

        // Create workspace nodes
        workspaces.forEach(ws => {
            const metadata = extractWorkspaceMetadata(ws.content, ws.fileName);
            const node = this.createWorkspaceNode(metadata, ws.filePath);
            nodes.push(node);
            nodeMap.set(node.id, node);
        });

        // Create feature nodes
        features.forEach(feat => {
            const metadata = extractFeatureMetadata(feat.content, feat.fileName);
            const node = this.createFeatureNode(metadata, feat.filePath);
            nodes.push(node);
            nodeMap.set(node.id, node);
        });

        // Create ideation nodes
        ideations.forEach(idea => {
            const metadata = extractIdeationMetadata(idea.content, idea.fileName);
            const node = this.createIdeationNode(metadata, idea.filePath);
            nodes.push(node);
            nodeMap.set(node.id, node);
        });

        // Build edges
        this.buildEdges(nodes, nodeMap, edges);

        return { nodes, edges };
    }

    /**
     * Create a workspace node
     */
    createWorkspaceNode(metadata, filePath) {
        return {
            id: metadata.id,
            type: 'workspace',
            data: {
                label: metadata.label,
                vaultId: metadata.id,
                path: filePath,
                ecosystem: metadata.ecosystem,
                contractVersion: metadata.contractVersion,
                status: metadata.status,
                locked: metadata.locked,
                lane: metadata.lane
            }
        };
    }

    /**
     * Create a feature node
     */
    createFeatureNode(metadata, filePath) {
        return {
            id: metadata.id,
            type: 'feature',
            data: {
                label: metadata.label,
                vaultId: metadata.id,
                path: filePath,
                status: metadata.status,
                lane: metadata.lane,
                contractLevel: metadata.contractLevel,
                workspaces: metadata.workspaces,
                dependencies: metadata.dependencies
            }
        };
    }

    /**
     * Create an ideation node
     */
    createIdeationNode(metadata, filePath) {
        return {
            id: metadata.id,
            type: 'ideation',
            data: {
                label: metadata.label,
                vaultId: metadata.id,
                path: filePath,
                status: metadata.status,
                lane: metadata.lane,
                linkedFeature: metadata.linkedFeature,
                locked: metadata.blocked
            }
        };
    }

    /**
     * Build edges from node relationships
     */
    buildEdges(nodes, nodeMap, edges) {
        nodes.forEach(node => {
            // Feature → Workspace edges (from Ecosystem Sync Matrix)
            if (node.type === 'feature' && node.data.workspaces) {
                node.data.workspaces.forEach(workspaceName => {
                    // Find workspace by label match
                    const workspace = nodes.find(n =>
                        n.type === 'workspace' &&
                        n.data.label.toLowerCase().includes(workspaceName.toLowerCase())
                    );

                    if (workspace) {
                        edges.push({
                            id: `${node.id}-${workspace.id}`,
                            source: node.id,
                            target: workspace.id,
                            type: 'sync'
                        });
                    }
                });
            }

            // Ideation → Feature edges (from Linked Feature)
            if (node.type === 'ideation' && node.data.linkedFeature) {
                const feature = nodeMap.get(node.data.linkedFeature);
                if (feature) {
                    edges.push({
                        id: `${node.id}-${feature.id}`,
                        source: node.id,
                        target: feature.id,
                        type: 'implements'
                    });
                }
            }

            // Feature → Feature edges (from Dependencies)
            if (node.type === 'feature' && node.data.dependencies) {
                node.data.dependencies.forEach(depName => {
                    // Try to find matching feature
                    const depFeature = nodes.find(n =>
                        n.type === 'feature' &&
                        (n.id === depName || n.data.label.includes(depName))
                    );

                    if (depFeature) {
                        edges.push({
                            id: `${node.id}-${depFeature.id}`,
                            source: node.id,
                            target: depFeature.id,
                            type: 'depends_on'
                        });
                    }
                });
            }
        });
    }
}

module.exports = GraphBuilder;
