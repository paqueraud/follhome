import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerReponseDemo } from '../../fixtures/demo.ts';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import { enregistrerReglages, REGLAGES_VIDES } from '../data/reglages.ts';
import { aujourdhuiParis } from '../data/temps.ts';
import { FichePoste, ListeTravaux } from './Travaux.tsx';

const LOT = '00 Préparation';
const POSTE = 'Préparation – poste 1';
const FICHE = `/travaux/poste?${new URLSearchParams({ lot: LOT, poste: POSTE }).toString()}`;

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[chemin]}>
        <Routes>
          <Route path="/travaux" element={<ListeTravaux />} />
          <Route path="/travaux/poste" element={<FichePoste />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Espaces insécables et fines remplacées par des espaces simples. */
const texte = (el: Element) => (el.textContent ?? '').replace(/\s/g, ' ');

beforeEach(() => {
  localStorage.clear();
  reinitialiserEcritures();
});
afterEach(() => vi.unstubAllGlobals());

describe('liste des travaux (démonstration)', () => {
  it('affiche le budget global, les lots et la liste à chiffrer', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    expect(screen.getByRole('heading', { name: 'Budget global' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Payé sur les devis retenus' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Avancement des travaux' })).toBeInTheDocument();
    expect(screen.getByText(LOT)).toBeInTheDocument();
    expect(screen.getByText('10 Extérieurs')).toBeInTheDocument();
    // Lignes à part : aléas et options, hors des blocs de lot.
    expect(screen.getByText(/Aléas et imprévus/)).toBeInTheDocument();
    expect(screen.getByText('Options (hors total)')).toBeInTheDocument();
    expect(screen.getByText('Clôture côté rue')).toBeInTheDocument();
    // Un dépassement est dit en texte.
    expect(screen.getAllByText(/Dépassement/).length).toBeGreaterThan(0);
  });

  it('filtre par statut et masque les postes terminés', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    const filtres = screen.getByRole('group', { name: 'Filtrer par statut' });
    fireEvent.click(within(filtres).getByRole('button', { name: 'Terminé' }));
    const liens = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('poste'));
    expect(liens().length).toBeGreaterThan(0);
    liens().forEach((a) => expect(a).toHaveTextContent('Terminé'));
    fireEvent.click(screen.getByLabelText('Masquer les postes terminés'));
    expect(
      screen.queryAllByRole('link').filter((a) => a.getAttribute('href')?.includes('poste')),
    ).toHaveLength(0);
  });

  it('ouvre la fiche d’un poste', async () => {
    afficher('/travaux');
    await screen.findByRole('heading', { name: 'Travaux' });
    fireEvent.click(screen.getByRole('link', { name: new RegExp(POSTE) }));
    expect(await screen.findByRole('heading', { name: POSTE })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Statut' })).toBeInTheDocument();
    expect(screen.getByText('Hypothèse de démonstration')).toBeInTheDocument();
  });
});

describe('fiche d’un poste (démonstration)', () => {
  it('enregistre un montant saisi à la française', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    const champ = screen.getByLabelText(/Devis retenu TTC/);
    fireEvent.change(champ, { target: { value: '1 234,5' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer\s?: Devis retenu TTC/ }));
    await waitFor(() => expect(texte(document.body)).toContain('Enregistré : 1 234,50 €'));
    expect(screen.getByLabelText(/Devis retenu TTC/)).toHaveValue('1234,5');
  });

  it('refuse un montant négatif avec un message en français', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    fireEvent.change(screen.getByLabelText(/Payé TTC/), { target: { value: '-50' } });
    fireEvent.submit(screen.getByLabelText(/Payé TTC/));
    expect(await screen.findByRole('alert')).toHaveTextContent('Montant invalide');
    expect(texte(document.body)).not.toContain('Enregistré : -50');
  });

  it('change le statut', async () => {
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    const groupe = screen.getByRole('group', { name: 'Statut' });
    fireEvent.click(within(groupe).getByRole('button', { name: 'Devis demandé' }));
    await waitFor(() =>
      expect(within(groupe).getByRole('button', { name: 'Devis demandé' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });

  it('signale un poste introuvable', async () => {
    afficher('/travaux/poste?lot=Inconnu&poste=Rien');
    expect(await screen.findByRole('alert')).toHaveTextContent('n’existe plus');
  });
});

describe('fiche d’un poste (script)', () => {
  it('envoie le devis au script avec la clé lot + poste', async () => {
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
          posts.push(JSON.parse(String(o.body)) as Record<string, unknown>);
          return new Response(JSON.stringify({ ok: true, ligne: 2, valeurs: { devis: 2500 } }));
        }
        return new Response(JSON.stringify(creerReponseDemo(aujourdhuiParis())));
      }),
    );
    afficher(FICHE);
    await screen.findByRole('heading', { name: POSTE });
    fireEvent.change(screen.getByLabelText(/Devis retenu TTC/), { target: { value: '2 500' } });
    fireEvent.submit(screen.getByLabelText(/Devis retenu TTC/));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      action: 'ecrire',
      jeton: 'j',
      tableau: 'detail',
      cle: { lot: LOT, poste: POSTE },
      libelle: POSTE,
      colonne: 'devis',
      valeur: 2500,
    });
  });
});
