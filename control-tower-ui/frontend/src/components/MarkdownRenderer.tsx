import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
}

class MarkdownErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false
    };

    public static getDerivedStateFromError(_: Error): State {
        return { hasError: true };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Markdown rendering error:', error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            return (
                <div className="p-4 bg-red-50 text-red-600 rounded-lg text-xs border border-red-100">
                    <p className="font-bold mb-1">Failed to render markdown content.</p>
                    <pre className="mt-2 text-[10px] opacity-70 overflow-auto max-h-32">
                        The vault file might contain syntax that is currently incompatible with the renderer.
                    </pre>
                    <button
                        className="mt-3 px-3 py-1 bg-white border border-red-200 rounded hover:bg-red-100 transition-colors"
                        onClick={() => this.setState({ hasError: false })}
                    >
                        Retry
                    </button>
                </div>
            );
        }

        return this.props.children;
    }
}

export function MarkdownRenderer({ content }: { content: string }) {
    return (
        <MarkdownErrorBoundary>
            <div className="markdown-content">
                <ReactMarkdown>{content}</ReactMarkdown>
            </div>
        </MarkdownErrorBoundary>
    );
}
