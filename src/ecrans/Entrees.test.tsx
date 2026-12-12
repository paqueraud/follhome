import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import App from '../App.tsx';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import { enregistrerReglages, REGLAGES_VIDES } from '../data/reglages.ts';
import { aujourdhuiParis } from '../data/temps.ts';

function afficher() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/finances/entrees']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  reinitialiserEcritures();
});
afterEach(() => vi.unstubAllGlobals());

const ligne = (libelle: string) => screen.getByText(libelle).closest('li')!;

describe('données d’entrée', () => {
  it('modifie le taux en démonstration et garde la trace de la séance', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Données d’entrée' });
    expect(screen.getByLabelText('Chiffres clés en direct')).toBeInTheDocument();
    expect(within(ligne('Taux nominal')).getByText('3,65 %')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Modifier : Taux nominal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Diminuer' }));
    expect(screen.getByLabelText('Taux nominal')).toHaveValue('3,6');
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer au classeur' }));
    await waitFor(() => expect(within(ligne('Taux nominal')).getByText('3,60 %')).toBeInTheDocument());
    expect(screen.getByText(/Modifications de la séance \(1\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tout remettre comme au début' }));
    await waitFor(() => expect(within(ligne('Taux nominal')).getByText('3,65 %')).toBeInTheDocument());
  });

  it('propose la liste du classeur, refuse une valeur absurde, montre les cellules calculées', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Données d’entrée' });
    fireEvent.click(screen.getByRole('button', { name: 'Modifier : Durée (années)' }));
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Durée (années)' })).getByRole('button', { name: '25' }),
    );
    await waitFor(() => expect(within(ligne('Durée (années)')).getByText('25')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Modifier : Prix d’achat de la maison' }));
    fireEvent.change(screen.getByLabelText('Prix d’achat de la maison'), { target: { value: 'cher' } });
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer au classeur' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nombre invalide');
    expect(within(ligne('Travaux avant emménagement (semaines)')).getByText('calculé')).toBeInTheDocument();
    expect(screen.queryByText(/Salaire net/)).toBeNull();
  });

  it('envoie la saisie au script', async () => {
    enregistrerReglages({
      ...REGLAGES_VIDES,
      urlScript: 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec',
      jeton: 'j',
    });
    const posts: Record<string, unknown>[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        if (o?.method === 'POST') {
          posts.push(JSON.parse(String(o.body)));
          return new Response(JSON.stringify({ ok: true }));
        }
        return new Response(JSON.stringify(creerReponseDemo(aujourdhuiParis())));
      }),
    );
    afficher();
    await screen.findByRole('heading', { name: 'Données d’entrée' });
    fireEvent.click(screen.getByRole('button', { name: 'Modifier : Taux nominal' }));
    fireEvent.change(screen.getByLabelText('Taux nominal'), { target: { value: '3,42' } });
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer au classeur' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      action: 'saisir',
      jeton: 'j',
      revenus: false,
      entree: { libelle: 'Taux nominal', valeur: 0.0342 },
    });
  });
});
