const FirestoreClient = require('./firestoreClient');
const { parseStatusYaml, getWorkspaces } = require('../parsers/yamlParser');

/**
 * Aggregate workspace health metrics from multiple sources
 */
class HealthAggregator {
    constructor(firestoreClient, knowledgePath) {
        this.firestore = firestoreClient;
        this.knowledgePath = knowledgePath || null;
    }

    /**
     * Get health metrics for a specific workspace
     */
    async getWorkspaceHealth(workspaceId) {
        try {
            // Fetch data from Firestore
            const [kpiSnapshots, alerts, agentActivity] = await Promise.all([
                this.firestore.getKPISnapshots(workspaceId, 1),
                this.firestore.getAlertRuns(workspaceId, 10),
                this.firestore.getAgentActivity(workspaceId, 10)
            ]);

            // Extract metrics
            const latestKPI = kpiSnapshots[0] || null;
            const criticalAlerts = alerts.filter(a => a.severity === 'critical').length;
            const highAlerts = alerts.filter(a => a.severity === 'high').length;

            const agentSuccessRate = this.calculateAgentSuccessRate(agentActivity);
            const daysSinceLastDeploy = this.calculateDaysSinceLastDeploy(latestKPI);
            const testCoverage = latestKPI?.testCoverage || 0;

            // Calculate health score
            const healthScore = this.calculateHealthScore({
                daysSinceLastDeploy,
                testCoverage,
                failedAgentRuns: agentActivity.filter(a => a.status === 'failed').length,
                criticalAlerts,
                contractCompliant: true // TODO: Implement contract validation
            });

            return {
                workspaceId,
                healthScore,
                status: this.getHealthStatus(healthScore),
                metrics: {
                    deployment: {
                        daysSinceLastDeploy,
                        lastDeployedAt: latestKPI?.lastDeployedAt || null
                    },
                    testing: {
                        coverage: testCoverage,
                        passingTests: latestKPI?.passingTests || 0,
                        totalTests: latestKPI?.totalTests || 0
                    },
                    agents: {
                        successRate: agentSuccessRate,
                        totalRuns: agentActivity.length,
                        failedRuns: agentActivity.filter(a => a.status === 'failed').length
                    },
                    alerts: {
                        critical: criticalAlerts,
                        high: highAlerts,
                        total: alerts.length
                    }
                },
                lastUpdated: new Date().toISOString()
            };
        } catch (error) {
            console.error(`Error aggregating health for ${workspaceId}:`, error);
            return this.getDefaultHealth(workspaceId);
        }
    }

    /**
     * Get health for all workspaces
     */
    async getAllWorkspacesHealth() {
        const workspaceIds = this.getWorkspaceIdsFromKnowledge();

        const healthPromises = workspaceIds.map(id => this.getWorkspaceHealth(id));
        const healthResults = await Promise.all(healthPromises);

        return healthResults.reduce((acc, health) => {
            acc[health.workspaceId] = health;
            return acc;
        }, {});
    }

    getWorkspaceIdsFromKnowledge() {
        if (!this.knowledgePath) {
            return [];
        }

        try {
            const statusData = parseStatusYaml(this.knowledgePath);
            return getWorkspaces(statusData)
                .map(ws => (ws.name || '').toLowerCase())
                .filter(Boolean);
        } catch (error) {
            console.error('Failed to load workspace list from knowledge:', error.message);
            return [];
        }
    }

    /**
     * Calculate health score (0-100)
     */
    calculateHealthScore(metrics) {
        let score = 100;

        // Deduct for stale deployments (>7 days)
        if (metrics.daysSinceLastDeploy > 7) {
            score -= 20;
        } else if (metrics.daysSinceLastDeploy > 3) {
            score -= 10;
        }

        // Deduct for low test coverage (<70%)
        if (metrics.testCoverage < 0.7) {
            score -= 15;
        } else if (metrics.testCoverage < 0.85) {
            score -= 5;
        }

        // Deduct for failed agent runs (5 points each)
        score -= (metrics.failedAgentRuns * 5);

        // Deduct for critical alerts (10 points each)
        score -= (metrics.criticalAlerts * 10);

        // Deduct for contract violations
        if (!metrics.contractCompliant) {
            score -= 25;
        }

        return Math.max(0, Math.min(100, score));
    }

    /**
     * Get health status from score
     */
    getHealthStatus(score) {
        if (score >= 80) return 'healthy';
        if (score >= 50) return 'warning';
        return 'critical';
    }

    /**
     * Calculate agent success rate
     */
    calculateAgentSuccessRate(agentActivity) {
        if (agentActivity.length === 0) return 1.0;

        const successfulRuns = agentActivity.filter(a => a.status === 'success').length;
        return successfulRuns / agentActivity.length;
    }

    /**
     * Calculate days since last deployment
     */
    calculateDaysSinceLastDeploy(latestKPI) {
        if (!latestKPI || !latestKPI.lastDeployedAt) {
            return 999; // Unknown
        }

        const lastDeploy = new Date(latestKPI.lastDeployedAt);
        const now = new Date();
        const diffMs = now - lastDeploy;
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        return diffDays;
    }

    /**
     * Get default health when Firestore is unavailable
     */
    getDefaultHealth(workspaceId) {
        return {
            workspaceId,
            healthScore: 0,
            status: 'unknown',
            metrics: {
                deployment: { daysSinceLastDeploy: null, lastDeployedAt: null },
                testing: { coverage: 0, passingTests: 0, totalTests: 0 },
                agents: { successRate: 0, totalRuns: 0, failedRuns: 0 },
                alerts: { critical: 0, high: 0, total: 0 }
            },
            lastUpdated: new Date().toISOString(),
            error: 'Firestore not available'
        };
    }
}

module.exports = HealthAggregator;
