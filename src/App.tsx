import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LibraryProvider } from './context/LibraryContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './components/AppShell';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { WordbookPage } from './pages/WordbookPage';
import { SettingsPage } from './pages/SettingsPage';
import { ReaderPage } from './pages/ReaderPage';

export default function App() {
  return (
    <LibraryProvider>
      <ToastProvider>
        <HashRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="library" element={<LibraryPage />} />
              <Route path="wordbook" element={<WordbookPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="read/:id" element={<ReaderPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
      </ToastProvider>
    </LibraryProvider>
  );
}
