import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock, TestTube, Zap } from 'lucide-react';
import { fetchWorkspaceHealth } from '../../api/controlTowerApi';
import type { WorkspaceHealthResponse } from '../../api/controlTowerApi';

interface HealthPanelProps {
    workspaceId: string;
}

export const HealthPanel: React.FC<HealthPanelProps> = ({ workspaceId }) => {
    const [health, setHealth] = useState<WorkspaceHealthResponse | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchHealth();
    }, [workspaceId]);

    const fetchHealth = async () => {
        try {
            setLoading(true);
            const data = await fetchWorkspaceHealth(workspaceId);
            setHealth(data);
        } catch (error) {
            console.error('Failed to fetch health:', error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="p-6 text-slate-400">
                <div className="animate-pulse">Loading health metrics...</div>
            </div>
        );
    }

    if (!health) {
        return (
            <div className="p-6 text-slate-400">
                <p>No health data available</p>
            </div>
        );
    }

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'healthy': return 'text-emerald-400';
            case 'warning': return 'text-amber-400';
            case 'critical': return 'text-red-400';
            default: return 'text-slate-400';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'healthy': return <CheckCircle2 className="w-5 h-5" />;
            case 'warning': return <AlertTriangle className="w-5 h-5" />;
            case 'critical': return <AlertTriangle className="w-5 h-5" />;
            default: return <Activity className="w-5 h-5" />;
        }
    };

    return (
        <div className="p-6 space-y-6">
            {/* Health Score */}
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">
                        Workspace Health
                    </h3>
                    <div className={`flex items-center gap-2 ${getStatusColor(health.status)}`}>
                        {getStatusIcon(health.status)}
                        <span className="text-lg font-semibold">{health.healthScore}/100</span>
                    </div>
                </div>

                {/* Health Score Bar */}
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                        className={`h-full transition-all duration-500 ${health.status === 'healthy' ? 'bg-emerald-500' :
                                health.status === 'warning' ? 'bg-amber-500' :
                                    'bg-red-500'
                            }`}
                        style={{ width: `${health.healthScore}%` }}
                    />
                </div>
            </div>

            {/* Deployment Status */}
            <div className="space-y-2">
                <div className="flex items-center gap-2 text-slate-300">
                    <Clock className="w-4 h-4 text-gold-400" />
                    <span className="text-sm font-medium">Deployment</span>
                </div>
                <div className="pl-6 space-y-1">
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Last Deploy</span>
                        <span className="text-slate-200">
                            {health.metrics.deployment.lastDeployedAt
                                ? new Date(health.metrics.deployment.lastDeployedAt).toLocaleDateString()
                                : 'Unknown'}
                        </span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Days Since</span>
                        <span className={`${health.metrics.deployment.daysSinceLastDeploy === null ? 'text-slate-400' :
                                health.metrics.deployment.daysSinceLastDeploy > 7 ? 'text-red-400' :
                                    health.metrics.deployment.daysSinceLastDeploy > 3 ? 'text-amber-400' :
                                        'text-emerald-400'
                            }`}>
                            {health.metrics.deployment.daysSinceLastDeploy ?? 'N/A'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Testing Metrics */}
            <div className="space-y-2">
                <div className="flex items-center gap-2 text-slate-300">
                    <TestTube className="w-4 h-4 text-gold-400" />
                    <span className="text-sm font-medium">Testing</span>
                </div>
                <div className="pl-6 space-y-1">
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Coverage</span>
                        <span className={`${health.metrics.testing.coverage >= 0.85 ? 'text-emerald-400' :
                                health.metrics.testing.coverage >= 0.7 ? 'text-amber-400' :
                                    'text-red-400'
                            }`}>
                            {(health.metrics.testing.coverage * 100).toFixed(0)}%
                        </span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Tests Passing</span>
                        <span className="text-slate-200">
                            {health.metrics.testing.passingTests} / {health.metrics.testing.totalTests}
                        </span>
                    </div>
                </div>
            </div>

            {/* Agent Activity */}
            <div className="space-y-2">
                <div className="flex items-center gap-2 text-slate-300">
                    <Zap className="w-4 h-4 text-gold-400" />
                    <span className="text-sm font-medium">Agent Activity</span>
                </div>
                <div className="pl-6 space-y-1">
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Success Rate</span>
                        <span className={`${health.metrics.agents.successRate >= 0.9 ? 'text-emerald-400' :
                                health.metrics.agents.successRate >= 0.7 ? 'text-amber-400' :
                                    'text-red-400'
                            }`}>
                            {(health.metrics.agents.successRate * 100).toFixed(0)}%
                        </span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Total Runs</span>
                        <span className="text-slate-200">{health.metrics.agents.totalRuns}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Failed Runs</span>
                        <span className="text-red-400">{health.metrics.agents.failedRuns}</span>
                    </div>
                </div>
            </div>

            {/* Alerts */}
            <div className="space-y-2">
                <div className="flex items-center gap-2 text-slate-300">
                    <AlertTriangle className="w-4 h-4 text-gold-400" />
                    <span className="text-sm font-medium">Alerts</span>
                </div>
                <div className="pl-6 space-y-1">
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Critical</span>
                        <span className="text-red-400">{health.metrics.alerts.critical}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">High</span>
                        <span className="text-amber-400">{health.metrics.alerts.high}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Total</span>
                        <span className="text-slate-200">{health.metrics.alerts.total}</span>
                    </div>
                </div>
            </div>

            {/* Last Updated */}
            <div className="pt-4 border-t border-slate-800">
                <p className="text-xs text-slate-500">
                    Last updated: {new Date(health.lastUpdated).toLocaleTimeString()}
                </p>
            </div>

            {/* Error Message */}
            {health.error && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                    <p className="text-xs text-amber-400">{health.error}</p>
                </div>
            )}
        </div>
    );
};
