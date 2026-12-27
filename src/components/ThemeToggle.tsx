import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

interface ThemeToggleProps {
  variant?: 'default' | 'home';
  compact?: boolean;
}

export function ThemeToggle({ variant = 'default', compact = false }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();

  if (variant === 'home') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#f7f4e8] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isDark ? <Sun className="w-3.5 h-3.5 text-[#facc15]" /> : <Moon className="w-3.5 h-3.5 text-[#bae6fd]" />}
        {!compact && <span>{isDark ? 'Light' : 'Dark'}</span>}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#d9e2dc] bg-white text-[#10201a] hover:border-[#1b4d3a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      {isDark ? <Sun className="w-3.5 h-3.5 text-[#facc15]" /> : <Moon className="w-3.5 h-3.5 text-[#1b4d3a]" />}
      {!compact && <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}
