const yaml = require('js-yaml');
const fs = require('fs');
const path = require('path');

/**
 * Parse status.yaml and return workspace registry
 */
function parseStatusYaml(knowledgePath) {
  const statusPath = path.join(knowledgePath, 'status.yaml');
  
  try {
    const fileContents = fs.readFileSync(statusPath, 'utf8');
    const data = yaml.load(fileContents);
    return data;
  } catch (error) {
    console.error('Error parsing status.yaml:', error);
    throw error;
  }
}

/**
 * Extract active features from status.yaml
 */
function getActiveFeatures(statusData) {
  return statusData.active_features || [];
}

/**
 * Extract workspace registry from status.yaml
 */
function getWorkspaces(statusData) {
  const workspaces = [];
  
  // OwnEdge ecosystem
  if (statusData.tracked_workspaces?.ownedge_ecosystem) {
    statusData.tracked_workspaces.ownedge_ecosystem.forEach(ws => {
      workspaces.push({
        ...ws,
        ecosystem: 'ownedge'
      });
    });
  }
  
  // Isolated projects
  if (statusData.tracked_workspaces?.isolated_projects) {
    statusData.tracked_workspaces.isolated_projects.forEach(ws => {
      workspaces.push({
        ...ws,
        ecosystem: 'isolated'
      });
    });
  }
  
  return workspaces;
}

/**
 * Get blocked branches from status.yaml
 */
function getBlockedBranches(statusData) {
  return statusData.blocked_branches || [];
}

module.exports = {
  parseStatusYaml,
  getActiveFeatures,
  getWorkspaces,
  getBlockedBranches
};
