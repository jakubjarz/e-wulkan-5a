// src/main.ts
// Lokalne fonty WOFF2 (@fontsource) z podzbiorami latin + latin-ext (pełne polskie znaki: ą ć ę ł ń ś ź ż ó)
// ZERO zewnętrznych zapytań do Google Fonts CDN!

import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-ext-400.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-ext-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-ext-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/plus-jakarta-sans/latin-ext-800.css';

import '@fontsource/space-mono/latin-400.css';
import '@fontsource/space-mono/latin-ext-400.css';
import '@fontsource/space-mono/latin-700.css';
import '@fontsource/space-mono/latin-ext-700.css';

import './styles/main.css';
import { GameDirector } from '@/core/GameDirector';

// Synchronizacja rzeczywistej wysokości widocznego okna na iOS Safari / Android Chrome / WebView
function syncVisibleViewportHeight(): void {
  const vh = Math.round(window.visualViewport?.height || window.innerHeight || 844);
  document.documentElement.style.setProperty('--app-height', `${vh}px`);
}

syncVisibleViewportHeight();
window.addEventListener('resize', syncVisibleViewportHeight);
window.addEventListener('orientationchange', syncVisibleViewportHeight);
window.visualViewport?.addEventListener('resize', syncVisibleViewportHeight);

const appRoot = document.querySelector<HTMLElement>('#app');
if (!appRoot) {
  throw new Error('Brak kontenera #app w index.html');
}

const director = new GameDirector(appRoot);
director.start();
