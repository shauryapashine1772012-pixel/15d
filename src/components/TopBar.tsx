import { Upload } from 'lucide-react';
import type { AppView } from '../types/audio';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onTriggerUpload: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'stage', label: 'Studio' },
  { id: 'library', label: 'Library' },
  { id: 'presets', label: 'Presets' },
];

export function TopBar({ activeView, onChangeView, onTriggerUpload }: TopBarProps) {
  return (
    <header className="relative z-20 h-14 shrink-0 flex items-center justify-between gap-6 px-4 sm:px-7 border-b border-[#E2E8F0] bg-white/85 backdrop-blur-xl">
      {/* Zone 1: Single-line Brand Wordmark */}
      <button
        type="button"
        onClick={() => onChangeView('stage')}
        className="font-display text-lg font-semibold tracking-tight text-[#0F172A] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm"
      >
        Aura
      </button>

      {/* Zone 2: Concise single-line navigation links */}
      <nav aria-label="Primary navigation" className="flex items-center gap-5 sm:gap-8 h-full">
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative h-full flex items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                isActive ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-t-full bg-[#2563EB]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onTriggerUpload}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-sm shadow-[#2563EB]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Add Audio</span>
          <span className="sm:hidden">Add</span>
        </button>
      </div>
    </header>
  );
}
