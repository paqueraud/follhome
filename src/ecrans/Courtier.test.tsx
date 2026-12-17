import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App.tsx';
import { lireCompromis, RUBRIQUES_COMPROMIS } from '../data/compromis.ts';
import { RUBRIQUES_COURTIER } from '../data/courtier.ts';
import { lireNotes } from '../data/questions.ts';

function afficher(chemin: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[chemin]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => localStorage.clear());

describe('rendez-vous courtier', () => {
  it('a des identifiants uniques, distincts de ceux du compromis', () => {
    const ids = RUBRIQUES_COURTIER.flatMap((r) => r.points.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
    const compromis = new Set(RUBRIQUES_COMPROMIS.flatMap((r) => r.points.map((p) => p.id)));
    expect(ids.filter((id) => compromis.has(id))).toEqual([]);
  });

  it('garde ses réponses à part de celles du compromis', () => {
    afficher('/courtier');
    expect(screen.getByRole('heading', { name: 'Rendez-vous courtier' })).toBeInTheDocument();
    const q = RUBRIQUES_COURTIER[0]!.points[0]!;
    fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(q.question.slice(0, 25)) }));
    expect(lireNotes('courtier').reponses[q.id]?.fait).toBe(true);
    expect(lireCompromis().reponses[q.id]).toBeUndefined();
  });
});
