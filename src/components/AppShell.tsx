import { useRef, useState, type ChangeEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookMarked,
  Download,
  Feather,
  Home,
  Library,
  Loader2,
  Moon,
  Settings,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import { Logo } from './Logo';
import { PasteTextModal } from './PasteTextModal';
import { InstallModal } from './InstallModal';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { cx } from '../lib/utils';

export const IMPORT_ACCEPT =
  '.pdf,.epub,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,application/pdf,application/epub+zip,text/plain,text/markdown,image/*';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/library', label: 'Library', icon: Library, end: false },
  { to: '/wordbook', label: 'Wordbook', icon: BookMarked, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { importFiles, importTask, vocab, settings, updateSettings } = useLibrary();
  const { toast } = useToast();
  const { canInstall, install } = useInstallPrompt();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  const openFilePicker = () => fileInputRef.current?.click();

  const handleFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const files = input.files;
    if (!files || !files.length) return;
    const { added, errors } = await importFiles(files);
    input.value = '';
    errors.forEach((message) => toast(message, 'error'));
    if (added.length === 1 && errors.length === 0) {
      toast(`“${added[0].title}” is ready.`, 'success');
      navigate(`/read/${added[0].id}`);
    } else if (added.length > 0) {
      toast(`${added.length} ${added.length === 1 ? 'item' : 'items'} added to your library.`, 'success');
      navigate('/library');
    }
  };

  const handleInstall = async () => {
    if (canInstall) {
      const outcome = await install();
      if (outcome === 'accepted') toast('Kagaz is being installed.', 'success');
    } else {
      setInstallOpen(true);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <NavLink to="/" className="sidebar-logo" aria-label="Kagaz home">
            <Logo />
          </NavLink>
          <nav className="side-nav" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => cx('side-link', isActive && 'is-active')}
                >
                  <Icon size={19} strokeWidth={1.9} />
                  <span>{item.label}</span>
                  {item.to === '/wordbook' && vocab.length > 0 && <span className="side-badge">{vocab.length}</span>}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-add">
          <span className="sidebar-add-kicker">Add to your shelf</span>
          <button type="button" className="btn btn-primary btn-block" onClick={openFilePicker}>
            <Upload size={17} />
            Import files
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => setPasteOpen(true)}>
            <Feather size={17} />
            Paste text on a page
          </button>
          <p className="sidebar-add-hint">PDF · EPUB · TXT · Markdown · Images</p>
        </div>

        <div className="sidebar-spacer" />

        <blockquote className="sidebar-quote">
          <span className="quote-mark" aria-hidden="true">
            “
          </span>
          <p>Read slowly. The page will wait.</p>
          <cite>— a note taped inside the cover</cite>
        </blockquote>

        <div className="sidebar-foot">
          <button
            type="button"
            className="side-tool"
            onClick={() => updateSettings({ theme: settings.theme === 'light' ? 'dark' : 'light' })}
            aria-label={settings.theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          >
            {settings.theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            <span>{settings.theme === 'light' ? 'Night mode' : 'Day mode'}</span>
          </button>
          <button type="button" className="side-tool" onClick={handleInstall}>
            {canInstall ? <Download size={17} /> : <Smartphone size={17} />}
            <span>{canInstall ? 'Install app' : 'Get the app'}</span>
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="mobile-top">
          <NavLink to="/" aria-label="Kagaz home">
            <Logo compact />
          </NavLink>
          <div className="mobile-top-actions">
            <button type="button" className="icon-btn" onClick={() => setPasteOpen(true)} aria-label="Paste text on a page" title="Paste text">
              <Feather size={19} />
            </button>
            <button type="button" className="icon-btn" onClick={openFilePicker} aria-label="Import files" title="Import files">
              <Upload size={19} />
            </button>
          </div>
        </header>

        <main className="page-wrap" key={location.pathname}>
          <Outlet context={{ openFilePicker, setPasteOpen }} />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => cx('bottom-link', isActive && 'is-active')}>
              <span className="bottom-icon">
                <Icon size={20} strokeWidth={1.9} />
                {item.to === '/wordbook' && vocab.length > 0 && <span className="bottom-badge">{vocab.length > 99 ? '99+' : vocab.length}</span>}
              </span>
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={IMPORT_ACCEPT}
        onChange={handleFiles}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      <PasteTextModal open={pasteOpen} onClose={() => setPasteOpen(false)} />
      <InstallModal open={installOpen} onClose={() => setInstallOpen(false)} />

      {importTask && (
        <div className="import-overlay" role="status" aria-live="polite">
          <div className="import-card">
            <span className="import-spinner">
              <Loader2 size={22} className="spin" />
            </span>
            <div className="import-copy">
              <strong>{importTask.label}</strong>
              {importTask.detail && <span className="import-detail">{importTask.detail}</span>}
              <div className="import-bar">
                <span style={{ width: `${Math.max(8, Math.round(((importTask.progress ?? 0.1) || 0.1) * 100))}%` }} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
