import { useEffect, useState } from 'react';
import { api } from './lib/api';
import { Header, type AppView } from './components/Header';
import { LandingView } from './components/LandingView';
import { ReportView } from './components/ReportView';
import { DashboardView } from './components/DashboardView';
import { MethodologyView } from './components/MethodologyView';
import { AuthModal } from './components/AuthModal';
import type {
  CareerLevel,
  CountryMarket,
  ResumeRecord,
  ResumeSummary,
  UserPublic,
} from '../shared/types';

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem('proofline-theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [view, setView] = useState<AppView>('landing');
  const [user, setUser] = useState<UserPublic | null>(null);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [activeResume, setActiveResume] = useState<ResumeRecord | null>(null);
  const [previousScore, setPreviousScore] = useState<number | null>(null);
  const [savedResumes, setSavedResumes] = useState<ResumeSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    window.localStorage.setItem('proofline-theme', theme);
  }, [theme]);

  useEffect(() => {
    api
      .me()
      .then((res) => {
        setUser(res.user);
        setGoogleOAuthConfigured(res.googleOAuthConfigured);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(''), 4500);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  async function refreshSavedResumes() {
    setLoadingList(true);
    try {
      const list = await api.listResumes();
      setSavedResumes(list);
    } catch {
      // Keep current list on transient error
    } finally {
      setLoadingList(false);
    }
  }

  function handleNavigate(next: AppView) {
    setView(next);
    setUploadError('');
    if (next === 'dashboard') {
      void refreshSavedResumes();
    }
  }

  async function handleViewSample() {
    setBusy(true);
    setUploadError('');
    try {
      const sample = await api.getSample();
      setActiveResume(sample);
      setPreviousScore(null);
      setView('report');
      setStatusMessage('Loaded sample report preview.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load sample report.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadFile(params: {
    file: File;
    targetRole: string;
    careerLevel: CareerLevel;
    countryMarket: CountryMarket;
    jobDescription: string;
  }) {
    setBusy(true);
    setUploadError('');
    try {
      const res = await api.uploadResume(params);
      setActiveResume(res.resume);
      setPreviousScore(null);
      setView('report');
      setStatusMessage(
        res.scannedPdfDetected
          ? 'Scanned PDF detected. Use the recovery box to paste selectable text.'
          : `Analyzed ${res.resume.originalFilename} — ${res.resume.latestReport?.totalScore ?? 0}/100.`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload resume.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitText(params: {
    text: string;
    targetRole: string;
    careerLevel: CareerLevel;
    countryMarket: CountryMarket;
    jobDescription: string;
  }) {
    setBusy(true);
    setUploadError('');
    try {
      const record = await api.submitTextResume(params);
      setActiveResume(record);
      setPreviousScore(null);
      setView('report');
      setStatusMessage(`Analyzed pasted resume — ${record.latestReport?.totalScore ?? 0}/100.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to analyze text.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenSavedResume(id: string) {
    setBusy(true);
    setUploadError('');
    try {
      const record = await api.getResume(id);
      setActiveResume(record);
      setPreviousScore(null);
      setView('report');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Could not open resume.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSavedResume(id: string) {
    await api.deleteResume(id);
    setSavedResumes((prev) => prev.filter((r) => r.id !== id));
    if (activeResume?.id === id) {
      setActiveResume(null);
      setPreviousScore(null);
    }
    setStatusMessage('Resume permanently deleted.');
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setStatusMessage('Signed out.');
    if (view === 'dashboard') {
      void refreshSavedResumes();
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header
        activeView={view}
        onNavigate={handleNavigate}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={() => void handleLogout()}
        hasActiveReport={Boolean(activeResume)}
      />

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-[var(--border-hairline)] bg-[var(--accent-soft)] px-4 py-2 text-center text-xs font-medium text-[var(--text-primary)]"
        >
          {statusMessage}
        </div>
      )}

      <main id="main-content" className="flex-1">
        {view === 'landing' && (
          <LandingView
            onUploadFile={handleUploadFile}
            onSubmitText={handleSubmitText}
            onViewSample={handleViewSample}
            onOpenMethodology={() => handleNavigate('methodology')}
            busy={busy}
            error={uploadError}
            onClearError={() => setUploadError('')}
          />
        )}

        {view === 'report' && activeResume && (
          <ReportView
            resume={activeResume}
            previousScore={previousScore}
            onResumeUpdated={(next, prevScore, message) => {
              setActiveResume(next);
              setPreviousScore(prevScore);
              setStatusMessage(message);
            }}
            onDeleted={() => {
              setActiveResume(null);
              setPreviousScore(null);
              setView('dashboard');
              setStatusMessage('Resume permanently deleted.');
              void refreshSavedResumes();
            }}
            onOpenRecoveryText={(text) =>
              handleSubmitText({
                text,
                targetRole: activeResume.targetRole,
                careerLevel: activeResume.careerLevel,
                countryMarket: activeResume.countryMarket,
                jobDescription: activeResume.jobDescription,
              })
            }
          />
        )}

        {view === 'dashboard' && (
          <DashboardView
            user={user}
            resumes={savedResumes}
            loading={loadingList}
            onOpenResume={(id) => void handleOpenSavedResume(id)}
            onDeleteResume={handleDeleteSavedResume}
            onStartNew={() => handleNavigate('landing')}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}

        {view === 'methodology' && (
          <MethodologyView onStartAnalyze={() => handleNavigate('landing')} />
        )}
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-muted)] sm:px-6">
          <span>ProofLine · Deterministic resume diagnostics &amp; ATS-safe export</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('methodology')}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              Scoring rules
            </button>
            <button
              type="button"
              onClick={() => void handleViewSample()}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              Sample report
            </button>
            <span>Encrypted at rest · 24h guest purge</span>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        googleOAuthConfigured={googleOAuthConfigured}
        onClose={() => setAuthOpen(false)}
        onSuccess={(signedInUser, claimed) => {
          setUser(signedInUser);
          setStatusMessage(
            claimed > 0
              ? `Signed in as ${signedInUser.name}. Claimed ${claimed} guest resume(s).`
              : `Signed in as ${signedInUser.name}.`
          );
          void refreshSavedResumes();
        }}
      />
    </div>
  );
}
