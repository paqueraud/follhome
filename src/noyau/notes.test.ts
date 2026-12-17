import { describe, expect, it } from 'vitest';
import { fusionnerNotes, normaliserNotes } from './notes.ts';

describe('fusion des notes', () => {
  it('garde la version la plus récente de chaque réponse', () => {
    const a = { reponses: { x: { fait: true, note: 'ancien', modifieLe: 1 } }, perso: [] };
    const b = { reponses: { x: { fait: false, note: 'nouveau', modifieLe: 2 } }, perso: [] };
    expect(fusionnerNotes(a, b).reponses.x?.note).toBe('nouveau');
    expect(fusionnerNotes(b, a).reponses.x?.note).toBe('nouveau');
  });

  it('ne perd jamais une saisie faite avant la synchronisation (sans date)', () => {
    const pc = { reponses: { x: { fait: true, note: 'réponse du notaire' } }, perso: [] };
    const vide = { reponses: { x: { fait: false, note: '' } }, perso: [] };
    expect(fusionnerNotes(vide, pc).reponses.x).toEqual({ fait: true, note: 'réponse du notaire' });
    expect(fusionnerNotes(pc, vide).reponses.x).toEqual({ fait: true, note: 'réponse du notaire' });
  });

  it('réunit les questions ajoutées et respecte les suppressions', () => {
    const a = { reponses: {}, perso: [{ id: 'p1', question: 'Clés ?', modifieLe: 1 }] };
    const b = {
      reponses: {},
      perso: [
        { id: 'p1', question: 'Clés ?', modifieLe: 3, supprime: true },
        { id: 'p2', question: 'Cuve ?', modifieLe: 2 },
      ],
    };
    const f = fusionnerNotes(a, b);
    expect(f.perso.map((p) => [p.id, Boolean(p.supprime)])).toEqual([
      ['p2', false],
      ['p1', true],
    ]);
  });

  it('ignore ce qui est mal formé', () => {
    expect(normaliserNotes({ reponses: { x: 'oui', y: { fait: true } }, perso: [{ id: 3 }] })).toEqual({
      reponses: { y: { fait: true, note: '' } },
      perso: [],
    });
    expect(normaliserNotes(null)).toEqual({ reponses: {}, perso: [] });
  });
});
