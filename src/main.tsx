import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.tsx';
import { enregistrerServiceWorker } from './data/miseAJour.ts';
import './index.css';

const client = new QueryClient();

const racine = document.getElementById('racine');
if (!racine) throw new Error('Élément #racine introuvable');

createRoot(racine).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <HashRouter>
        <App />
      </HashRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// Hors connexion : l'application est gardée sur l'appareil (version publiée seulement).
if (import.meta.env.PROD) void enregistrerServiceWorker();
