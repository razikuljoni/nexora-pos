'use client';

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 p-4 text-center space-y-4">
      <AlertTriangle className="w-10 h-10 text-rose-500" />
      <div>
        <h2 className="text-lg font-bold text-white">Something went wrong</h2>
        <p className="text-xs text-slate-400 mt-1 max-w-xs">A critical error occurred while mounting the terminal interface.</p>
      </div>
      <button
        onClick={() => reset()}
        className="px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-sky-950 transition"
      >
        <RefreshCw className="w-4 h-4" />
        Reload Terminal
      </button>
    </div>
  );
}
