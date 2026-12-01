export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 p-4">
      <div className="w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full animate-spin mb-4" />
      <div className="font-bold text-sm text-white">Loading NEXORA Terminal...</div>
    </div>
  );
}
