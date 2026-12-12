import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { reinitialiserEcritures } from '../data/ecritures.ts';
import Conseils from './Conseils.tsx';

function afficher() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/conseils']}>
        <Routes>
          <Route path="/conseils" element={<Conseils />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  reinitialiserEcritures();
});

describe('conseils', () => {
  it('regroupe les astuces par thème', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Conseils' });
    const groupes = document.querySelectorAll('details > summary');
    const themes = [...groupes].map((s) => s.textContent ?? '');
    expect(themes.some((t) => t.startsWith('Financement'))).toBe(true);
    expect(themes.some((t) => t.startsWith('Vente'))).toBe(true);
    const financement = [...document.querySelectorAll('details')].find((d) =>
      d.querySelector('summary')?.textContent?.startsWith('Financement'),
    )!;
    expect(within(financement).getByText('Faire jouer la concurrence entre banques')).toBeInTheDocument();
    expect(within(financement).getByText('Déléguer l’assurance emprunteur')).toBeInTheDocument();
    expect(within(financement).queryByText('Soigner les photos de l’annonce')).not.toBeInTheDocument();
  });

  it('change le statut en un geste (mode démonstration)', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Conseils' });
    const caseFait = screen.getByRole('checkbox', {
      name: /Soigner les photos de l’annonce : marquer comme fait/,
    });
    fireEvent.click(caseFait);
    expect(
      await screen.findByRole('checkbox', { name: /Soigner les photos de l’annonce : fait/ }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  it('change le statut par le sélecteur', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Conseils' });
    const ligne = screen.getByText('Demander le détail des frais').closest('li')!;
    fireEvent.click(within(ligne).getByRole('button', { name: 'Changer le statut' }));
    fireEvent.click(within(ligne).getByRole('button', { name: 'En cours' }));
    const apres = screen.getByText('Demander le détail des frais').closest('li')!;
    expect(await within(apres).findByText('En cours')).toBeInTheDocument();
  });

  it('masque ce qui est fait', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Conseils' });
    expect(screen.getByText('Faire estimer par trois agences')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Masquer ce qui est fait' }));
    expect(screen.queryByText('Faire estimer par trois agences')).not.toBeInTheDocument();
    expect(screen.getByText('Soigner les photos de l’annonce')).toBeInTheDocument();
  });

  it('affiche les idées triées par priorité', async () => {
    afficher();
    await screen.findByRole('heading', { name: 'Conseils' });
    const section = screen.getByRole('region', { name: 'Idées et recommandations' });
    const priorites = within(section)
      .getAllByRole('listitem')
      .map((li) => (li.textContent ?? '').match(/Haute|Moyenne|Basse/)?.[0]);
    expect(priorites).toEqual(['Haute', 'Haute', 'Moyenne', 'Basse']);
  });
});
