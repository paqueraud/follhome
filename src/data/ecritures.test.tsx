import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import App from '../App.tsx';
import { reinitialiserEcritures } from './ecritures.ts';
import { enregistrerReglages, REGLAGES_VIDES } from './reglages.ts';
import { aujourdhuiParis } from './temps.ts';

const URL_TEST = 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec';
const JALON = 'Signature de la promesse de vente';

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[chemin]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const caseDe = (libelle: string) => screen.getByRole('checkbox', { name: new RegExp(`^${libelle} :`) });

beforeEach(() => {
  localStorage.clear();
  reinitialiserEcritures();
});
afterEach(() => vi.unstubAllGlobals());

describe('écritures en mode démonstration', () => {
  it('cocher un jalon le passe à « Fait » localement, sans appel réseau', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    afficher('/jalons');
    await screen.findByRole('heading', { name: 'Jalons' });
    fireEvent.click(caseDe(JALON));
    await waitFor(() => expect(caseDe(JALON)).toHaveAttribute('aria-checked', 'true'));
    expect(f).not.toHaveBeenCalled();
  });
});

describe('écritures avec le script', () => {
  beforeEach(() => enregistrerReglages({ ...REGLAGES_VIDES, urlScript: URL_TEST, jeton: 'j' }));

  it('garde la modification en file hors connexion, puis l’envoie au retour du réseau', async () => {
    const donnees = creerReponseDemo(aujourdhuiParis());
    let enLigne = true;
    const posts: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, options?: RequestInit) => {
        if (!enLigne) throw new TypeError('Failed to fetch');
        if (options?.method === 'POST') {
          posts.push(JSON.parse(String(options.body)));
          return new Response(JSON.stringify({ ok: true, ligne: 19, valeurs: { statut: 'Fait' } }));
        }
        return new Response(JSON.stringify(donnees));
      }),
    );
    afficher('/jalons');
    await screen.findByText(JALON);

    enLigne = false;
    fireEvent.click(caseDe(JALON));
    // Affichage immédiat, et modification en attente.
    await waitFor(() => expect(caseDe(JALON)).toHaveAttribute('aria-checked', 'true'));
    expect(await screen.findByText(/1 modification/)).toBeInTheDocument();
    expect(posts).toHaveLength(0);

    enLigne = true;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      action: 'ecrire',
      jeton: 'j',
      tableau: 'jalons',
      cle: { n: '3' },
      libelle: JALON,
      colonne: 'statut',
      valeur: 'Fait',
    });
    await waitFor(() => expect(screen.queryByText(/1 modification/)).toBeNull());
  });

  it('abandonne une modification refusée et l’explique', async () => {
    const donnees = creerReponseDemo(aujourdhuiParis());
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, options?: RequestInit) =>
        options?.method === 'POST'
          ? new Response(JSON.stringify({ ok: false, erreur: 'ligne_modifiee' }))
          : new Response(JSON.stringify(donnees)),
      ),
    );
    afficher('/jalons');
    await screen.findByText(JALON);
    fireEvent.click(caseDe(JALON));
    const alerte = await screen.findByRole('alert');
    expect(within(alerte).getByText(/La ligne a changé/)).toBeInTheDocument();
    await waitFor(() => expect(caseDe(JALON)).toHaveAttribute('aria-checked', 'false'));
  });
});
