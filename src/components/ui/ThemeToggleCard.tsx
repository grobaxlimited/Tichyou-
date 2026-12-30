import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export function ThemeToggleCard() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
      <div>
        <h2 className="text-base font-bold text-[#172B4D]">Appearance</h2>
        <p className="text-sm text-[#5A6B85] mt-0.5">
          Choose between light and dark mode across the entire Grobaax app.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Appearance theme">
        <button
          type="button"
          role="radio"
          aria-checked={theme === 'light'}
          onClick={() => setTheme('light')}
          className={`flex items-center gap-3 p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
            theme === 'light'
              ? 'border-[#1769E8] bg-[#F1F6FF]'
              : 'border-[#E2E8F0] bg-[#F5F8FF] hover:border-[#60A5FA]'
          }`}
        >
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              theme === 'light'
                ? 'bg-[#1769E8] text-white'
                : 'bg-white text-[#4A5A73] border border-[#DCE6F5]'
            }`}
          >
            <Sun className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#172B4D]">Light Mode</p>
            <p className="text-xs text-[#64748B]">Bright &amp; crisp</p>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={theme === 'dark'}
          onClick={() => setTheme('dark')}
          className={`flex items-center gap-3 p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
            theme === 'dark'
              ? 'border-[#1769E8] bg-[#F1F6FF]'
              : 'border-[#E2E8F0] bg-[#F5F8FF] hover:border-[#60A5FA]'
          }`}
        >
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              theme === 'dark'
                ? 'bg-[#1769E8] text-white'
                : 'bg-white text-[#4A5A73] border border-[#DCE6F5]'
            }`}
          >
            <Moon className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#172B4D]">Dark Mode</p>
            <p className="text-xs text-[#64748B]">Easy on the eyes</p>
          </div>
        </button>
      </div>
    </div>
  );
}
