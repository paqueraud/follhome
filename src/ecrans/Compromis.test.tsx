import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.tsx';
import { enregistrerCompromis, lireCompromis, RUBRIQUES_COMPROMIS, versTexte } from '../data/compromis.ts';
import { enregistrerReglages, REGLAGES_VIDES } from '../data/reglages.ts';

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
afterEach(() => vi.unstubAllGlobals());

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
    expect(lireCompromis().reponses[q.id]).toMatchObject({ fait: true, note: 'Taux plafond retenu' });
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

  it('synchronise avec le script : envoie les notes locales et reçoit celles de l’autre appareil', async () => {
    enregistrerReglages({
      ...REGLAGES_VIDES,
      urlScript: 'https://script.google.com/macros/s/' + 'test-identifiant-fictif' + '/exec',
      jeton: 'j',
    });
    const q1 = RUBRIQUES_COMPROMIS[0]!.points[0]!;
    const q2 = RUBRIQUES_COMPROMIS[1]!.points[0]!;
    enregistrerCompromis({ reponses: { [q1.id]: { fait: true, note: 'Saisi sur le PC' } }, perso: [] });
    const envois: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_u: string, o?: RequestInit) => {
        const corps = JSON.parse(String(o?.body)) as { notes: { reponses: Record<string, unknown> } };
        envois.push(corps);
        return new Response(
          JSON.stringify({
            ok: true,
            notes: {
              reponses: {
                ...corps.notes.reponses,
                [q2.id]: { fait: true, note: 'Vu sur le téléphone', modifieLe: 5 },
              },
              perso: [],
            },
          }),
        );
      }),
    );
    afficher();
    expect(await screen.findByText('synchronisé ✓')).toBeInTheDocument();
    expect(envois[0]).toMatchObject({ action: 'notes', cle: 'compromis' });
    expect(screen.getByDisplayValue('Vu sur le téléphone')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Saisi sur le PC')).toBeInTheDocument();
    expect(lireCompromis().reponses[q2.id]?.note).toBe('Vu sur le téléphone');
  });
});
