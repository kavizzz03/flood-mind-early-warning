export default function Footer({
  label = 'FloodMind Sri Lanka · River Monitoring & Early Warning System',
  variant = 'light',
}: {
  label?: string;
  variant?: 'light' | 'dark';
}) {
  if (variant === 'dark') {
    return (
      <footer className="bg-slate-950 border-t border-slate-900 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] mt-8 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-mono text-slate-400 text-center sm:text-left">
          <p className="break-words">&copy; {new Date().getFullYear()} {label}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 bg-slate-900 border border-slate-800 px-4 py-1.5 rounded-xl text-slate-400">
            <i className="fas fa-microchip text-cyan-400" />
            <span className="text-cyan-400 font-bold tracking-wide uppercase">Team Fable Four</span>
            <span className="text-slate-700">|</span>
            <span className="text-slate-300">DevFest AI Kasthiram 2026</span>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="bg-white border-t border-[#E6E1D6] pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] mt-8 relative z-10">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-[#6B7280] text-center sm:text-left">
        <p className="break-words">&copy; {new Date().getFullYear()} {label}</p>
        <div className="flex flex-wrap items-center justify-center gap-2 bg-[#FAF8F4] border border-[#E6E1D6] px-3.5 py-1.5 rounded-full text-[#4B5563]">
          <i className="fas fa-microchip text-[#0E5A64]" />
          <span className="text-[#0E5A64] font-bold tracking-wide uppercase text-xs">Team Fable Four</span>
          <span className="text-[#D1CBC0]">|</span>
          <span className="text-[#374151] text-xs font-medium">DevFest AI Kasthiram 2026</span>
        </div>
      </div>
    </footer>
  );
}
