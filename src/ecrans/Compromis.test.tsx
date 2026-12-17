import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App.tsx';
import { lireCompromis, RUBRIQUES_COMPROMIS, versTexte } from '../data/compromis.ts';

function afficher() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/compromis']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => localStorage.clear());

describe('signature du compromis', () => {
  it('a des identifiants uniques', () => {
    const ids = RUBRIQUES_COMPROMIS.flatMap((r) => r.points.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('coche une question, note la réponse et la garde après rechargement', () => {
    const { unmount } = afficher();
    const total = RUBRIQUES_COMPROMIS.reduce((n, r) => n + r.points.length, 0);
    expect(screen.getByText(`0 / ${total} vérifiés`)).toBeInTheDocument();
    const q = RUBRIQUES_COMPROMIS[0]!.points[0]!;
    fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(q.question.slice(0, 30)) }));
    expect(screen.getByText(`1 / ${total} vérifiés`)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: '+ Noter la réponse' })[0]!);
    fireEvent.change(screen.getByRole('textbox', { name: `Réponse : ${q.question}` }), {
      target: { value: 'Taux plafond retenu' },
    });
    unmount();
    expect(lireCompromis().reponses[q.id]).toEqual({ fait: true, note: 'Taux plafond retenu' });
    afficher();
    expect(screen.getByDisplayValue('Taux plafond retenu')).toBeInTheDocument();
  });

  it('ajoute une question personnelle et filtre celles qui restent à poser', () => {
    afficher();
    fireEvent.change(screen.getByRole('textbox', { name: 'Nouvelle question' }), {
      target: { value: 'Date de remise des clés ?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(screen.getByText('Date de remise des clés ?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /Date de remise des clés/ }));
    fireEvent.click(screen.getByRole('button', { name: 'À poser' }));
    expect(screen.queryByText('Date de remise des clés ?')).not.toBeInTheDocument();
    expect(versTexte(lireCompromis())).toContain('[x] Date de remise des clés ?');
  });
});
