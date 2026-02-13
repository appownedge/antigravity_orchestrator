const matter = require('gray-matter');
const fs = require('fs');
const path = require('path');

/**
 * Parse a markdown file and extract frontmatter + content
 */
function parseMarkdown(filePath) {
    try {
        const fileContents = fs.readFileSync(filePath, 'utf8');
        const { data, content } = matter(fileContents);

        return {
            metadata: data,
            content: content.trim()
        };
    } catch (error) {
        console.error(`Error parsing markdown ${filePath}:`, error);
        return null;
    }
}

/**
 * Extract metadata from markdown content (non-frontmatter)
 * Looks for key-value patterns like "**Status**: Active"
 */
function extractInlineMetadata(content) {
    const metadata = {};

    // Extract patterns like **Key**: Value
    const keyValueRegex = /\*\*([^*]+)\*\*:\s*([^\n]+)/g;
    let match;

    while ((match = keyValueRegex.exec(content)) !== null) {
        const key = match[1].trim();
        const value = match[2].trim();
        metadata[key] = value;
    }

    return metadata;
}

/**
 * Parse all markdown files in a directory
 */
function parseDirectory(dirPath) {
    const files = [];

    try {
        if (!fs.existsSync(dirPath)) {
            return files;
        }

        const entries = fs.readdirSync(dirPath);

        entries.forEach(entry => {
            const fullPath = path.join(dirPath, entry);
            const stat = fs.statSync(fullPath);

            if (stat.isFile() && entry.endsWith('.md')) {
                const parsed = parseMarkdown(fullPath);
                if (parsed) {
                    const inlineMetadata = extractInlineMetadata(parsed.content);
                    files.push({
                        filename: entry,
                        path: fullPath,
                        ...parsed,
                        inlineMetadata
                    });
                }
            }
        });
    } catch (error) {
        console.error(`Error parsing directory ${dirPath}:`, error);
    }

    return files;
}

/**
 * Extract workspace-specific metadata
 */
function extractWorkspaceMetadata(content, fileName) {
    const inline = extractInlineMetadata(content);

    // Extract dependencies from "## Dependencies" section
    const dependencies = [];
    const depsMatch = content.match(/## Dependencies\s*\n([\s\S]*?)(?=\n##|$)/);
    if (depsMatch) {
        const depsList = depsMatch[1];
        const depLines = depsList.match(/^-\s*(.+)$/gm);
        if (depLines) {
            dependencies.push(...depLines.map(line => line.replace(/^-\s*/, '').trim()));
        }
    }

    // Determine ecosystem from Type field
    const typeField = inline['Type'] || '';
    const ecosystem = typeField.toLowerCase().includes('ownedge') ? 'ownedge' : 'isolated';

    // Extract locked status
    const lockedLanes = inline['Locked Lanes'] || 'None';
    const locked = lockedLanes !== 'None';

    return {
        id: fileName.toLowerCase().replace(/\s+/g, '_'),
        label: content.match(/^#\s+(.+)$/m)?.[1] || fileName,
        path: inline['Path'] || `~/${fileName}`,
        ecosystem,
        contractVersion: inline['Contract Version'] || 'v0.1',
        status: inline['Active'] === 'Yes' ? 'active' : 'inactive',
        locked,
        lane: locked ? lockedLanes.toLowerCase() : null,
        dependencies
    };
}

/**
 * Extract feature-specific metadata
 */
function extractFeatureMetadata(content, fileName) {
    const inline = extractInlineMetadata(content);

    // Extract feature ID from title or inline metadata
    const featureId = inline['Feature ID'] || fileName;

    // Extract execution lane
    const laneField = inline['Execution Lane'] || '';
    let lane = null;
    if (laneField.toLowerCase().includes('green')) lane = 'green';
    else if (laneField.toLowerCase().includes('amber')) lane = 'amber';
    else if (laneField.toLowerCase().includes('red')) lane = 'red';

    // Extract dependencies
    const dependencies = [];
    const depsMatch = content.match(/## Dependencies\s*\n([\s\S]*?)(?=\n##|$)/);
    if (depsMatch) {
        const depsList = depsMatch[1];
        // Look for Upstream and Downstream
        const upstreamMatch = depsList.match(/Upstream[:\s]*(.+)/i);
        const downstreamMatch = depsList.match(/Downstream[:\s]*(.+)/i);
        if (upstreamMatch) dependencies.push(upstreamMatch[1].trim());
        if (downstreamMatch) dependencies.push(downstreamMatch[1].trim());
    }

    // Extract linked workspaces from Ecosystem Sync Matrix
    const workspaces = [];
    const matrixMatch = content.match(/## Ecosystem Sync Matrix\s*\n([\s\S]*?)(?=\n##|$)/);
    if (matrixMatch) {
        const tableContent = matrixMatch[1];
        const workspaceLines = tableContent.match(/\|\s*\*\*([^*]+)\*\*/g);
        if (workspaceLines) {
            workspaces.push(...workspaceLines.map(line =>
                line.replace(/\|\s*\*\*|\*\*/g, '').trim()
            ));
        }
    }

    return {
        id: featureId,
        label: content.match(/^#\s+(.+)$/m)?.[1] || featureId,
        status: (inline['Status'] || 'pending').toLowerCase(),
        lane,
        contractLevel: inline['Contract Level'] || 'L0',
        dependencies,
        workspaces
    };
}

/**
 * Extract ideation-specific metadata
 */
function extractIdeationMetadata(content, fileName) {
    const inline = extractInlineMetadata(content);

    // Extract linked feature
    const linkedFeatureMatch = content.match(/\*\*Linked Feature\*\*:\s*\[([^\]]+)\]/);
    const linkedFeature = linkedFeatureMatch ? linkedFeatureMatch[1] : null;

    // Extract execution lane
    const laneField = inline['Execution Lane'] || '';
    let lane = null;
    if (laneField.toLowerCase().includes('green')) lane = 'green';
    else if (laneField.toLowerCase().includes('amber')) lane = 'amber';
    else if (laneField.toLowerCase().includes('red')) lane = 'red';

    // Check if blocked
    const statusField = inline['Status'] || '';
    const blocked = statusField.toLowerCase().includes('blocked');

    return {
        id: inline['Branch ID'] || fileName.toLowerCase().replace(/\s+/g, '_'),
        label: content.match(/^#\s+(.+)$/m)?.[1] || fileName,
        status: statusField.toLowerCase() || 'active',
        lane,
        linkedFeature,
        blocked
    };
}

module.exports = {
    parseMarkdown,
    extractInlineMetadata,
    parseDirectory,
    extractWorkspaceMetadata,
    extractFeatureMetadata,
    extractIdeationMetadata
};
