const chokidar = require('chokidar');

/**
 * Watch knowledge vault for file changes and trigger callbacks
 */
class FileWatcher {
    constructor(knowledgePath, onChangeCallback) {
        this.knowledgePath = knowledgePath;
        this.onChangeCallback = onChangeCallback;
        this.watcher = null;
    }

    /**
     * Start watching the knowledge vault
     */
    start() {
        if (this.watcher) {
            console.warn('File watcher already running');
            return;
        }

        // Watch markdown files in workspaces, features, and ideation directories
        const watchPaths = [
            `${this.knowledgePath}/workspaces/**/*.md`,
            `${this.knowledgePath}/features/**/*.md`,
            `${this.knowledgePath}/ideation/**/*.md`
        ];

        this.watcher = chokidar.watch(watchPaths, {
            ignored: /(^|[\/\\])\../, // Ignore dotfiles
            persistent: true,
            ignoreInitial: true // Don't trigger on initial scan
        });

        this.watcher
            .on('add', path => {
                console.log(`📄 File added: ${path}`);
                this.onChangeCallback('add', path);
            })
            .on('change', path => {
                console.log(`✏️  File changed: ${path}`);
                this.onChangeCallback('change', path);
            })
            .on('unlink', path => {
                console.log(`🗑️  File deleted: ${path}`);
                this.onChangeCallback('unlink', path);
            })
            .on('error', error => {
                console.error('File watcher error:', error);
            });

        console.log('👁️  File watcher started for knowledge vault');
    }

    /**
     * Stop watching
     */
    stop() {
        if (this.watcher) {
            this.watcher.close();
            this.watcher = null;
            console.log('File watcher stopped');
        }
    }
}

module.exports = FileWatcher;
