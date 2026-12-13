import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './styles.css';
import { isApp } from './native.ts';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// Works offline once it has loaded: the service worker keeps the app's files.
// The installed app has its files inside already, so it needs none.
if ('serviceWorker' in navigator && import.meta.env.PROD && !import.meta.env.VITE_DEMO && !isApp()) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is a bonus */ }); });
}
