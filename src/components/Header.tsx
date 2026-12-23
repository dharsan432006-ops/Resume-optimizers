import { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import type { UserPublic } from '../../shared/types';

export type AppView = 'landing' | 'report' | 'dashboard' | 'methodology';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  user: UserPublic | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  hasActiveReport: boolean;
}

export function Header({
  activeView,
  onNavigate,
  theme,
  onToggleTheme,
  user,
  onOpenAuth,
  onLogout,
  hasActiveReport,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navBtnClass = (isActive: boolean) =>
    `whitespace-nowrap shrink-0 text-sm font-medium pb-0.5 transition-colors cursor-pointer ${
      isActive
        ? 'text-[var(--text-primary)] border-b border-[var(--accent)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;

  function go(view: AppView) {
    setMobileMenuOpen(false);
    onNavigate(view);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => go('landing')}
          className="font-display text-xl font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          ProofLine
        </button>

        {/* Zone 2: Clean single-line navigation links (desktop) */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          <button
            type="button"
            onClick={() => go('landing')}
            className={navBtnClass(activeView === 'landing')}
          >
            Analyze
          </button>
          {hasActiveReport && (
            <button
              type="button"
              onClick={() => go('report')}
              className={navBtnClass(activeView === 'report')}
            >
              Report
            </button>
          )}
          <button
            type="button"
            onClick={() => go('dashboard')}
            className={navBtnClass(activeView === 'dashboard')}
          >
            Saved
          </button>
          <button
            type="button"
            onClick={() => go('methodology')}
            className={navBtnClass(activeView === 'methodology')}
          >
            Rules
          </button>
        </nav>

        {/* Zone 3: Theme toggle + account action + mobile nav trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={onLogout}
              title={`Signed in as ${user.email}`}
              className="whitespace-nowrap shrink-0 rounded-md border border-[var(--border-hairline)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="whitespace-nowrap shrink-0 rounded-md bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile"
          className="flex flex-col gap-1 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 md:hidden"
        >
          <button
            type="button"
            onClick={() => go('landing')}
            className={`rounded-md px-3 py-2 text-left text-sm font-medium ${activeView === 'landing' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
          >
            Analyze
          </button>
          {hasActiveReport && (
            <button
              type="button"
              onClick={() => go('report')}
              className={`rounded-md px-3 py-2 text-left text-sm font-medium ${activeView === 'report' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
            >
              Report
            </button>
          )}
          <button
            type="button"
            onClick={() => go('dashboard')}
            className={`rounded-md px-3 py-2 text-left text-sm font-medium ${activeView === 'dashboard' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
          >
            Saved
          </button>
          <button
            type="button"
            onClick={() => go('methodology')}
            className={`rounded-md px-3 py-2 text-left text-sm font-medium ${activeView === 'methodology' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
          >
            Rules
          </button>
        </nav>
      )}
    </header>
  );
}
