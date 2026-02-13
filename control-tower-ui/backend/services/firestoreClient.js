const admin = require('firebase-admin');

/**
 * Firestore Client for read-only access to OwnEdge operational data
 */
class FirestoreClient {
    constructor() {
        this.db = null;
        this.initialized = false;
    }

    /**
     * Initialize Firestore Admin SDK
     */
    initialize() {
        if (this.initialized) {
            console.log('Firestore already initialized');
            return;
        }

        try {
            // Check if service account path is configured
            const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
            const projectId = process.env.FIREBASE_PROJECT_ID;

            if (!serviceAccountPath || !projectId) {
                console.warn('⚠️  Firestore credentials not configured. Skipping initialization.');
                console.warn('   Set FIREBASE_SERVICE_ACCOUNT_PATH and FIREBASE_PROJECT_ID in .env');
                return;
            }

            const serviceAccount = require(serviceAccountPath);

            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
                projectId: projectId
            });

            this.db = admin.firestore();
            this.initialized = true;
            console.log('✅ Firestore initialized successfully');
        } catch (error) {
            console.error('❌ Failed to initialize Firestore:', error.message);
            console.warn('   Control Tower will run without Firestore integration');
        }
    }

    /**
     * Check if Firestore is available
     */
    isAvailable() {
        return this.initialized && this.db !== null;
    }

    /**
     * Get KPI snapshots for a workspace
     */
    async getKPISnapshots(workspaceId, limit = 10) {
        if (!this.isAvailable()) {
            return [];
        }

        try {
            const snapshot = await this.db
                .collection('kpi_snapshots')
                .where('workspaceId', '==', workspaceId)
                .orderBy('timestamp', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error(`Error fetching KPI snapshots for ${workspaceId}:`, error);
            return [];
        }
    }

    /**
     * Get daily briefings for a workspace
     */
    async getDailyBriefings(workspaceId, limit = 7) {
        if (!this.isAvailable()) {
            return [];
        }

        try {
            const snapshot = await this.db
                .collection('daily_briefings')
                .where('workspaceId', '==', workspaceId)
                .orderBy('date', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error(`Error fetching daily briefings for ${workspaceId}:`, error);
            return [];
        }
    }

    /**
     * Get alert runs for a workspace
     */
    async getAlertRuns(workspaceId, limit = 20) {
        if (!this.isAvailable()) {
            return [];
        }

        try {
            const snapshot = await this.db
                .collection('alert_runs')
                .where('workspaceId', '==', workspaceId)
                .where('severity', 'in', ['critical', 'high'])
                .orderBy('timestamp', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error(`Error fetching alert runs for ${workspaceId}:`, error);
            return [];
        }
    }

    /**
     * Get recent alerts across all workspaces
     */
    async getRecentAlerts(limit = 50) {
        if (!this.isAvailable()) {
            return [];
        }

        try {
            const snapshot = await this.db
                .collection('alert_runs')
                .where('severity', 'in', ['critical', 'high'])
                .orderBy('timestamp', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error fetching recent alerts:', error);
            return [];
        }
    }

    /**
     * Get agent activity for a workspace
     */
    async getAgentActivity(workspaceId, limit = 20) {
        if (!this.isAvailable()) {
            return [];
        }

        try {
            const snapshot = await this.db
                .collection('agent_executions')
                .where('workspaceId', '==', workspaceId)
                .orderBy('timestamp', 'desc')
                .limit(limit)
                .get();

            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error(`Error fetching agent activity for ${workspaceId}:`, error);
            return [];
        }
    }
}

module.exports = FirestoreClient;
