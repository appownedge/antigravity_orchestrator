const fs = require('fs').promises;
const path = require('path');

/**
 * Recursively scan the knowledge vault and extract all workspace, feature, and ideation files
 */
class KnowledgeScanner {
    constructor(knowledgePath) {
        this.knowledgePath = knowledgePath;
    }

    /**
     * Main entry point - scan entire knowledge vault
     */
    async scanKnowledgeVault() {
        try {
            const workspaces = await this.scanDirectory(
                path.join(this.knowledgePath, 'workspaces'),
                'workspace'
            );

            const features = await this.scanDirectory(
                path.join(this.knowledgePath, 'features'),
                'feature'
            );

            const ideations = await this.scanDirectory(
                path.join(this.knowledgePath, 'ideation'),
                'ideation'
            );

            return { workspaces, features, ideations };
        } catch (error) {
            console.error('Error scanning knowledge vault:', error);
            return { workspaces: [], features: [], ideations: [] };
        }
    }

    /**
     * Recursively scan a directory for markdown files
     */
    async scanDirectory(dirPath, type) {
        const files = [];

        try {
            const entries = await fs.readdir(dirPath, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(dirPath, entry.name);

                if (entry.isDirectory()) {
                    // Recursively scan subdirectories
                    const subFiles = await this.scanDirectory(fullPath, type);
                    files.push(...subFiles);
                } else if (entry.isFile() && entry.name.endsWith('.md')) {
                    // Read markdown file
                    const fileData = await this.readMarkdownFile(fullPath, type);
                    if (fileData) {
                        files.push(fileData);
                    }
                }
            }
        } catch (error) {
            // Directory might not exist, return empty array
            console.warn(`Directory not found or inaccessible: ${dirPath}`);
        }

        return files;
    }

    /**
     * Read and parse a markdown file
     */
    async readMarkdownFile(filePath, type) {
        try {
            const content = await fs.readFile(filePath, 'utf-8');
            const fileName = path.basename(filePath, '.md');

            return {
                type,
                filePath,
                fileName,
                content,
                lastModified: (await fs.stat(filePath)).mtime
            };
        } catch (error) {
            console.error(`Error reading file ${filePath}:`, error);
            return null;
        }
    }
}

module.exports = KnowledgeScanner;
