import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import App from '../App.tsx';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import { enregistrerReglages, REGLAGES_VIDES } from '../data/reglages.ts';
import { aujourdhuiParis } from '../data/temps.ts';

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[chemin]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  reinitialiserEcritures();
});
afterEach(() => vi.unstubAllGlobals());

describe('frise', () => {
  it('range tout du plus ancien au plus lointain, avec le repère d’aujourd’hui', async () => {
    afficher('/frise');
    await screen.findByRole('heading', { name: 'Frise' });
    const liens = screen
      .getAllByRole('link')
      .filter((a) => /^\/(jalons|a-faire)\/|^\/vigilance$/.test(a.getAttribute('href') ?? ''));
    expect(liens.length).toBeGreaterThan(30);
    expect(screen.getByLabelText('Aujourd’hui')).toBeInTheDocument();
    expect(screen.getByLabelText('Synthèse des statuts')).toHaveTextContent(/% fait/);
    // Le marqueur est après un élément passé et avant un élément futur.
    const texte = document.body.textContent ?? '';
    expect(texte.indexOf('Aujourd’hui ·')).toBeGreaterThan(texte.indexOf('En retard'));
  });

  it('filtre par type', async () => {
    afficher('/frise');
    await screen.findByRole('heading', { name: 'Frise' });
    const avant = screen.getAllByText('Démarche').length;
    expect(avant).toBeGreaterThan(0);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Types affichés' })).getByRole('button', {
        name: /Démarches/,
      }),
    );
    expect(screen.queryAllByText('Démarche')).toHaveLength(0);
  });
});

describe('ajout', () => {
  it('ajoute un jalon en mode démonstration, visible dans la liste', async () => {
    afficher('/ajouter?type=jalon');
    await screen.findByRole('heading', { name: 'Ajouter' });
    fireEvent.change(screen.getByLabelText('Jalon'), { target: { value: 'Visite de pré-réception' } });
    fireEvent.change(screen.getByLabelText('Repère'), { target: { value: 'Acte d’achat' } });
    fireEvent.click(screen.getByRole('button', { name: '-7' }));
    expect(screen.getByText(/Onglet « Jalons », après/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au classeur' }));
    expect(await screen.findByRole('heading', { name: 'Jalons' })).toBeInTheDocument();
    expect(screen.getByText('Visite de pré-réception')).toBeInTheDocument();
  });

  it('refuse un formulaire sans intitulé', async () => {
    afficher('/ajouter?type=demarche');
    await screen.findByRole('heading', { name: 'Ajouter' });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au classeur' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Donnez un intitulé.');
  });

  it('envoie une démarche au script', async () => {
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
          return new Response(JSON.stringify({ ok: true, numero: 19 }));
        }
        return new Response(JSON.stringify(creerReponseDemo(aujourdhuiParis())));
      }),
    );
    afficher('/ajouter?type=demarche');
    await screen.findByRole('heading', { name: 'Ajouter' });
    fireEvent.change(screen.getByLabelText('À faire'), { target: { value: 'Résilier internet' } });
    fireEvent.change(screen.getByLabelText('Catégorie'), { target: { value: '5. Déménagement' } });
    fireEvent.change(screen.getByLabelText('Responsable'), { target: { value: 'Vous' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au classeur' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      action: 'ajouter',
      jeton: 'j',
      ajout: { type: 'demarche', libelle: 'Résilier internet', categorie: '5. Déménagement', qui: 'Vous' },
    });
    // Retour à la liste « À faire » (le faux script ne garde pas la ligne : rien à relire).
    expect(await screen.findByRole('heading', { name: 'À faire' })).toBeInTheDocument();
  });
});
