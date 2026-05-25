import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './ui/Button';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 rounded-2xl flex items-center justify-center mb-6 border border-red-100 dark:border-red-900/50 shadow-lg animate-pulse">
            <AlertTriangle className="w-8 h-8" />
          </div>
          
          <h1 className="text-2xl font-bold text-surface-900 dark:text-white mb-2">
            Something went wrong
          </h1>
          
          <p className="text-sm text-surface-500 dark:text-surface-400 max-w-md mb-8">
            An unexpected error occurred in this view. Don't worry, your cart and session are safe. Try resetting the page.
          </p>

          <Button 
            onClick={this.handleReset}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-medium transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            Go to Home
          </Button>

          {process.env.NODE_ENV === 'development' && this.state.error && (
            <div className="mt-8 text-left max-w-2xl w-full p-4 bg-surface-100 dark:bg-surface-800 rounded-xl overflow-auto max-h-40 border border-surface-200 dark:border-surface-700">
              <p className="text-xs font-mono text-red-600 dark:text-red-400 font-bold mb-1">
                {this.state.error.toString()}
              </p>
              <pre className="text-[10px] font-mono text-surface-600 dark:text-surface-300">
                {this.state.error.stack}
              </pre>
            </div>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}
