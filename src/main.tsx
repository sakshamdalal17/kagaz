import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/newsreader/wght-italic.css';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/fraunces/wght-italic.css';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/caveat';
import './styles/global.css';
import './styles/reader.css';
import App from './App';

// autoUpdate: a new service worker takes over on the next load, quietly.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
