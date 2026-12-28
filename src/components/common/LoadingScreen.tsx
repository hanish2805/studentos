import { Loader2 } from 'lucide-react';
import { Logo } from './Logo';

interface LoadingScreenProps {
  message?: string;
  fullScreen?: boolean;
}

export function LoadingScreen({ message = 'Loading workspace...', fullScreen = true }: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-4 px-6 ${
        fullScreen ? 'min-h-screen bg-slate-50 dark:bg-slate-950' : 'py-16'
      }`}
    >
      {fullScreen && <Logo />}
      <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-blue-700 dark:text-blue-400" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}
