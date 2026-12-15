import React from 'react';
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom';
import router from './router/Router';
import '@fontsource-variable/montserrat/wght.css';
import './index.css';
import './styles/ui.css';

createRoot(document.getElementById('root')).render(
  <RouterProvider router={router}/>
)

// PWA: registra el service worker solo en la versión publicada (HTTPS)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}

// Guarda el aviso de instalación del navegador para ofrecerlo desde Configuración
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__instalarPwa = e;
  window.dispatchEvent(new Event('pwa-lista'));
});
window.addEventListener('appinstalled', () => { window.__instalarPwa = null; window.dispatchEvent(new Event('pwa-lista')); });
