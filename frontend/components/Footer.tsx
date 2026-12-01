export default function Footer({ label = 'FloodMind Automated Flood Early Warning Infrastructure.' }: { label?: string }) {
  return (
    <footer className="bg-slate-950 border-t border-slate-900 py-6 mt-8 relative z-10">
      <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] font-mono text-slate-500">
        <p>&copy; {new Date().getFullYear()} {label}</p>
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-4 py-1.5 rounded-xl text-slate-400">
          <i className="fas fa-microchip text-cyan-400" />
          <span className="text-cyan-400 font-bold tracking-wide uppercase">Team Fable Four</span>
          <span className="text-slate-700">|</span>
          <span className="text-slate-300">DevFest AI Kasthiram 2026</span>
        </div>
      </div>
    </footer>
  );
}
