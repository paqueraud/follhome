import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import Recherche from './Recherche.tsx';

function Adresse() {
  const l = useLocation();
  return <div data-testid="adresse">{l.pathname + l.search}</div>;
}

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[chemin]}>
        <Routes>
          <Route path="/recherche" element={<Recherche />} />
        </Routes>
        <Adresse />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  reinitialiserEcritures();
});

describe('recherche', () => {
  it('invite à taper au moins deux caractères', async () => {
    afficher('/recherche');
    expect(await screen.findByText(/Tapez au moins 2 caractères/)).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('lit le terme dans l’adresse et trouve sans accents', async () => {
    afficher('/recherche?q=echeance');
    const synthese = await screen.findByRole('region', { name: /Synthèse/ });
    const mark = within(synthese).getAllByText('échéance')[0]!;
    expect(mark.tagName).toBe('MARK');
    expect(mark.closest('a')).toHaveAttribute('href', '/finances');
  });

  it('regroupe par type avec le compte et des liens vers les écrans', async () => {
    afficher('/recherche?q=notaire');
    expect(await screen.findByRole('status')).toHaveTextContent(/résultats/);
    const demarches = screen.getByRole('region', { name: /Démarches/ });
    const liens = within(demarches).getAllByRole('link');
    expect(liens.length).toBeGreaterThan(0);
    expect(liens[0]).toHaveAttribute('href', expect.stringMatching(/^\/a-faire\//));
    const astuces = screen.getByRole('region', { name: /Astuces/ });
    expect(within(astuces).getAllByRole('link')[0]).toHaveAttribute('href', '/conseils');
  });

  it('met à jour l’adresse à la frappe et signale l’absence de résultat', async () => {
    afficher('/recherche');
    const champ = await screen.findByRole('searchbox');
    fireEvent.change(champ, { target: { value: 'zzqx' } });
    expect(await screen.findByText(/Aucun résultat pour « zzqx »/)).toBeInTheDocument();
    expect(screen.getByTestId('adresse')).toHaveTextContent('/recherche?q=zzqx');
  });
});
