import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import { enregistrerReglages, REGLAGES_VIDES } from '../data/reglages.ts';
import Finances from './Finances.tsx';

function afficher() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/finances']}>
        <Finances />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  reinitialiserEcritures();
});

describe('écran Finances (démonstration)', () => {
  it('affiche les chiffres clés et le lien vers les données d’entrée', async () => {
    afficher();
    expect(await screen.findByRole('heading', { name: 'Finances' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chiffres clés' })).toBeInTheDocument();
    expect(screen.getAllByText('Coût total du crédit').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/74\s350,27\s€/).length).toBeGreaterThan(0);
    // Colonnes b et c du taux d'endettement.
    expect(screen.getAllByText(/33,12\s%/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/28,75\s%/).length).toBeGreaterThan(0);
    const lien = screen.getByRole('link', { name: /Modifier les données d.entrée/ });
    expect(lien).toHaveAttribute('href', '/finances/entrees');
  });

  it('dessine la courbe du capital restant dû et les prochains décaissements', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Finances' });
    expect(screen.getByRole('img', { name: 'Courbe du capital restant dû' })).toBeInTheDocument();
    expect(screen.getByText(/^Capital restant dû : /)).toBeInTheDocument();
    const liste = screen.getByRole('list', { name: 'Prochains décaissements' });
    expect(liste.querySelectorAll('li')).toHaveLength(12);
  });

  it('affiche les tableaux de sensibilité en listes, sans tableau', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Finances' });
    expect(screen.getByText('4. QUELLE DURÉE POUR LE PRÊT ?')).toBeInTheDocument();
    expect(screen.getAllByText('Mensualité').length).toBeGreaterThan(0);
    expect(document.querySelector('table')).toBeNull();
    expect(screen.getByText('Taux actuels')).toBeInTheDocument();
    expect(screen.getByText('Frais de notaire')).toBeInTheDocument();
  });

  it('n’affiche aucune donnée de revenus quand l’option est désactivée', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Finances' });
    expect(screen.queryByText(/Revenus mensuels retenus/)).toBeNull();
    expect(screen.queryByText(/Salaire net/)).toBeNull();
    expect(screen.queryByText(/Reste à vivre$/)).toBeNull();
    expect(screen.queryByText(/Énergie/)).toBeNull();
    expect(document.body.textContent).not.toMatch(/5\s000\s€/);
    expect(
      screen.getAllByText('Masqué (revenus et charges désactivés dans Réglages)').length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('affiche revenus et charges quand l’option est active', async () => {
    enregistrerReglages({ ...REGLAGES_VIDES, revenus: true });
    afficher();
    await screen.findByRole('heading', { name: 'Finances' });
    expect(screen.getByText('Revenus mensuels retenus')).toBeInTheDocument();
    expect(screen.getByText('Énergie')).toBeInTheDocument();
    expect(screen.queryByText('Masqué (revenus et charges désactivés dans Réglages)')).toBeNull();
  });
});
