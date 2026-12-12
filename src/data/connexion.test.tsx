import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import App from '../App.tsx';
import { diagnostiquer, lireScript } from './client.ts';
import { cleSource } from './donnees.ts';
import {
  enregistrerReglages,
  lienConfiguration,
  lireReglages,
  REGLAGES_VIDES,
  verifierUrlScript,
} from './reglages.ts';

const URL_TEST = 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec';
const reponseJson = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('verifierUrlScript', () => {
  it('accepte une adresse /exec et refuse le reste', () => {
    expect(verifierUrlScript(URL_TEST)).toBeNull();
    expect(verifierUrlScript('')).toBeNull();
    expect(verifierUrlScript(URL_TEST.replace('/exec', '/dev'))).toMatch(/dev/);
    expect(verifierUrlScript('https://exemple.fr/exec')).toMatch(/commencer/);
  });
});

describe('client du script', () => {
  it('fait un GET simple, sans en-tête, avec action et jeton', async () => {
    const f = vi.fn(async () => reponseJson(creerReponseDemo('2027-01-13')));
    vi.stubGlobal('fetch', f);
    const r = await lireScript(URL_TEST, 'jeton-x', true);
    expect(r.ok).toBe(true);
    const [adresse, options] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(adresse).toBe(`${URL_TEST}?action=lire&jeton=jeton-x&revenus=1`);
    expect(options.headers).toBeUndefined();
    expect(options.redirect).toBeUndefined();
  });

  it('traduit les erreurs du script en français', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reponseJson({ ok: false, erreur: 'jeton_invalide' })),
    );
    await expect(diagnostiquer(URL_TEST, 'mauvais')).rejects.toThrow(/Jeton refusé/);
  });

  it('explique une page HTML à la place du JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>Erreur</html>')),
    );
    await expect(lireScript(URL_TEST, 'j', false)).rejects.toThrow(/Tout le monde/);
  });

  it('signale une absence de réseau', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(lireScript(URL_TEST, 'j', false)).rejects.toThrow(/Pas de réponse/);
  });
});

function Adresse() {
  const l = useLocation();
  return <output data-testid="adresse">{l.pathname + l.search}</output>;
}

describe('lien de configuration', () => {
  it('enregistre l’adresse et le jeton, puis les retire de l’adresse', async () => {
    const lien = lienConfiguration('https://exemple.fr/follhome/', {
      urlScript: URL_TEST,
      jeton: 'jeton-secret',
    });
    const hash = lien.split('#')[1]!;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reponseJson(creerReponseDemo('2027-01-13'))),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[hash]}>
          <App />
          <Routes>
            <Route path="*" element={<Adresse />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('adresse').textContent).toBe('/reglages?configure=1'));
    expect(lireReglages()).toMatchObject({ urlScript: URL_TEST, jeton: 'jeton-secret' });
    expect(screen.getByTestId('adresse').textContent).not.toContain('jeton-secret');
  });

  it('n’enregistre rien si le lien est invalide', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/config?u=https://exemple.fr&j=x']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/incomplet ou invalide/)).toBeInTheDocument();
    expect(lireReglages()).toEqual(REGLAGES_VIDES);
  });
});

describe('hors connexion', () => {
  it('affiche les dernières données gardées quand le script ne répond pas', async () => {
    const reglages = { ...REGLAGES_VIDES, urlScript: URL_TEST, jeton: 'j' };
    enregistrerReglages(reglages);
    const gardee = { ...creerReponseDemo('2027-01-13'), luLe: '2026-01-13T07:00:00+01:00' };
    localStorage.setItem(
      'follhome.donnees',
      JSON.stringify({ source: cleSource(reglages), reponse: gardee }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument();
    expect(
      await screen.findByText(/données du 13\/01\/2026 à 07:00/, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Mode démonstration/)).toBeNull();
  });
});
