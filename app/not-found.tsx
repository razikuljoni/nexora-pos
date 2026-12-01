import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 p-4 text-center space-y-4">
      <SearchX className="w-10 h-10 text-amber-500" />
      <div>
        <h1 className="text-xl font-black text-white font-mono">404</h1>
        <p className="text-xs text-slate-400 mt-1 max-w-xs">Route not found in NEXORA terminal.</p>
      </div>
      <Link
        href="/"
        className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-2 border border-slate-700 transition"
      >
        <ArrowLeft className="w-4 h-4" />
        Return to POS Checkout
      </Link>
    </div>
  );
}
