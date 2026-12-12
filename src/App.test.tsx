import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import App from './App.tsx';

function afficher(chemin: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[chemin]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('App en mode démonstration', () => {
  it('affiche le tableau de bord avec ses blocs', async () => {
    afficher('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeInTheDocument();
    expect(screen.getAllByText('Mode démonstration : données fictives').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Prochaine étape' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Échéances critiques/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Budget des travaux' })).toBeInTheDocument();
  });

  it('affiche la frise des échéances avec le repère « aujourd’hui »', async () => {
    afficher('/echeances');
    expect(await screen.findByRole('heading', { level: 1, name: 'Échéances' })).toBeInTheDocument();
    expect(screen.getByLabelText('Aujourd’hui')).toBeInTheDocument();
  });
});
