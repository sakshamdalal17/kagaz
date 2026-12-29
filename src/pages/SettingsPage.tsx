import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookMarked,
  Check,
  CloudOff,
  Database,
  Download,
  HardDrive,
  Info,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { InstallModal } from '../components/InstallModal';
import { useLibrary } from '../context/LibraryContext';

import { useToast } from '../context/ToastContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import type { PaperStyle } from '../types';
import { cx, formatBytes, PAPER_LABEL } from '../lib/utils';

const PAPERS: PaperStyle[] = ['handmade', 'ruled', 'parchment', 'newsprint', 'classic'];
const GOALS = [10, 15, 20, 30, 45, 60];

export function SettingsPage() {
  const navigate = useNavigate();
  const { settings, updateSettings, docs, vocab, restoreDemo, resetAllData, weekly } = useLibraryWithExtras();
  const { toast } = useToast();
  const { canInstall, standalone, install } = useInstallPrompt();
  const [name, setName] = useState(settings.name);
  const [storage, setStorage] = useState<{ usage?: number; quota?: number } | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(settings.name);
  }, [settings.name]);

  useEffect(() => {
    let cancelled = false;
    navigator.storage?.estimate?.().then((est) => {
      if (!cancelled) setStorage({ usage: est.usage, quota: est.quota });
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [docs.length, vocab.length]);

  const nameDirty = name.trim() !== settings.name;

  const saveName = async () => {
    await updateSettings({ name: name.trim() || 'Reader' });
    toast('Your name was saved.', 'success');
  };

  const handleInstall = async () => {
    if (standalone) return;
    if (canInstall) {
      const outcome = await install();
      if (outcome === 'accepted') toast('Kagaz is being installed.', 'success');
    } else {
      setInstallGuideOpen(true);
    }
  };

  const handleRestore = async () => {
    await restoreDemo();
    toast('The three sample reads are back on your shelf.', 'success');
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      await resetAllData();
      setResetOpen(false);
      toast('Everything was reset. Sample reads are ready again.', 'success');
      navigate('/');
    } catch {
      toast('Could not reset your reading room.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-page page-enter">
      <header className="page-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h1 className="page-title">Make the room yours.</h1>
          <p className="page-sub">Small comforts for reading — your name, daily goal, paper, and how Kagaz runs on your device.</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon">
              <UserRound size={19} />
            </span>
            <div>
              <h2>You, the reader</h2>
              <p>The name on the cover of your reading room.</p>
            </div>
          </div>
          <div className="settings-body">
            <label className="field">
              <span className="field-label">What should we call you?</span>
              <div className="input-row">
                <input
                  className="input"
                  type="text"
                  value={name}
                  maxLength={32}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && nameDirty) void saveName();
                  }}
                  placeholder="Reader"
                />
                <button type="button" className="btn btn-primary" onClick={saveName} disabled={!nameDirty}>
                  <Save size={16} />
                  Save
                </button>
              </div>
            </label>

            <div className="field">
              <span className="field-label">Daily reading goal</span>
              <div className="goal-options" role="radiogroup" aria-label="Daily reading goal">
                {GOALS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    role="radio"
                    aria-checked={settings.dailyGoalMin === min}
                    className={cx('goal-option', settings.dailyGoalMin === min && 'is-active')}
                    onClick={() => void updateSettings({ dailyGoalMin: min })}
                  >
                    <strong>{min}</strong>
                    <span>min</span>
                  </button>
                ))}
              </div>
              <p className="field-hint">A modest goal you keep is better than an ambitious one you skip.</p>
            </div>

            <div className="field">
              <span className="field-label">Reading-room light</span>
              <div className="theme-toggle" role="radiogroup" aria-label="Theme">
                <button
                  type="button"
                  role="radio"
                  aria-checked={settings.theme === 'light'}
                  className={cx('theme-option', settings.theme === 'light' && 'is-active')}
                  onClick={() => void updateSettings({ theme: 'light' })}
                >
                  <Sun size={17} />
                  Paper &amp; daylight
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={settings.theme === 'dark'}
                  className={cx('theme-option', settings.theme === 'dark' && 'is-active')}
                  onClick={() => void updateSettings({ theme: 'dark' })}
                >
                  <Moon size={17} />
                  Night reading
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon settings-icon-sage">
              <BookMarked size={19} />
            </span>
            <div>
              <h2>Paper &amp; pages</h2>
              <p>The default wallpaper for pasted pages and new text files.</p>
            </div>
          </div>
          <div className="settings-body">
            <div className="field">
              <span className="field-label">Favourite paper</span>
              <div className="paper-picker paper-picker-wide" role="radiogroup" aria-label="Favourite paper">
                {PAPERS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={settings.defaultPaper === p}
                    className={cx('paper-option', settings.defaultPaper === p && 'is-active')}
                    onClick={() => void updateSettings({ defaultPaper: p })}
                  >
                    <span className={cx('paper-swatch', `swatch-${p}`)} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="paper-option-label">{PAPER_LABEL[p]}</span>
                  </button>
                ))}
              </div>
              <p className="field-hint">
                You can still switch paper, typeface, size, and line spacing inside any book from the appearance button.
              </p>
            </div>
            <div className="settings-note">
              <CloudOff size={18} />
              <p>
                <strong>Read without a signal.</strong> Your library, highlights, bookmarks, and Wordbook live in this device’s local storage
                and open offline. Only the highlighted word or phrase is sent for dictionary lookup.
              </p>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon settings-icon-gold">
              <Smartphone size={19} />
            </span>
            <div>
              <h2>Kagaz on your phone</h2>
              <p>Install the reading room for a full-screen, app-like experience.</p>
            </div>
          </div>
          <div className="settings-body">
            <div className="install-row">
              <div>
                <strong>{standalone ? 'Installed on this device' : 'Install as an app'}</strong>
                <p>
                  {standalone
                    ? 'You’re reading in the installed app. Everything works just like the web version, with a place on your home screen.'
                    : 'Adds an icon to your home screen, opens without browser bars, and keeps your library available offline.'}
                </p>
              </div>
              <button
                type="button"
                className={cx('btn', standalone ? 'btn-ghost' : 'btn-primary')}
                onClick={handleInstall}
                disabled={standalone}
              >
                {standalone ? <Check size={17} /> : canInstall ? <Download size={17} /> : <Smartphone size={17} />}
                {standalone ? 'Installed' : canInstall ? 'Install now' : 'How to install'}
              </button>
            </div>
            <div className="install-row install-row-muted">
              <div className="install-row-icon">
                <HardDrive size={19} />
              </div>
              <div>
                <strong>Local storage used</strong>
                <p>
                  {storage?.usage != null
                    ? `${formatBytes(storage.usage)} used${storage.quota ? ` of about ${formatBytes(storage.quota)} available` : ''}.`
                    : 'Kagaz uses this browser’s private storage for your pages, highlights, and Wordbook.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon settings-icon-rose">
              <Database size={19} />
            </span>
            <div>
              <h2>Library &amp; data</h2>
              <p>Your shelf, samples, and a clean slate if you ever want one.</p>
            </div>
          </div>
          <div className="settings-body">
            <div className="data-stats">
              <div>
                <strong>{docs.length}</strong>
                <span>titles on shelf</span>
              </div>
              <div>
                <strong>{vocab.length}</strong>
                <span>Wordbook entries</span>
              </div>
              <div>
                <strong>{weekly.minutes}</strong>
                <span>minutes this week</span>
              </div>
            </div>
            <div className="data-actions">
              <button type="button" className="btn btn-ghost" onClick={handleRestore}>
                <RefreshCw size={16} />
                Restore sample reads
              </button>
              <button type="button" className="btn btn-danger-ghost" onClick={() => setResetOpen(true)}>
                <Trash2 size={16} />
                Reset everything
              </button>
            </div>
            <p className="field-hint">
              Restoring samples brings back the three demo reads without touching your own files. Resetting clears all documents, highlights,
              notes, and stats on this device.
            </p>
          </div>
        </section>

        <section className="settings-card settings-about">
          <div className="settings-card-head">
            <span className="settings-icon settings-icon-ink">
              <Info size={19} />
            </span>
            <div>
              <h2>About Kagaz</h2>
              <p>Version 1.0 · A quieter place to read.</p>
            </div>
          </div>
          <div className="settings-body">
            <div className="about-grid">
              <div>
                <ShieldCheck size={17} />
                <strong>Private by design</strong>
                <p>Documents never leave your device. There is no account and no cloud library.</p>
              </div>
              <div>
                <BookMarked size={17} />
                <strong>Meanings from open sources</strong>
                <p>Lookups use Wiktionary, the Free Dictionary API, and a built-in glossary when offline.</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <InstallModal open={installGuideOpen} onClose={() => setInstallGuideOpen(false)} />

      <Modal open={resetOpen} onClose={() => !busy && setResetOpen(false)} title="Reset your reading room?" size="sm">
        <div className="confirm-body">
          <span className="confirm-icon">
            <Trash2 size={21} />
          </span>
          <p>
            This removes <strong>every imported file, pasted page, highlight, bookmark, Wordbook entry, and reading stat</strong> stored on this
            device. The three sample reads will be placed back on the shelf. This cannot be undone.
          </p>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setResetOpen(false)} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleReset} disabled={busy}>
            <Trash2 size={16} />
            Reset everything
          </button>
        </div>
      </Modal>
    </div>
  );
}

// The provider exposes weekSeconds; present it as minutes for the settings summary.
function useLibraryWithExtras() {
  const lib = useLibrary();
  const weekly = { minutes: Math.round(lib.weekSeconds / 60) };
  return { ...lib, weekly };
}
