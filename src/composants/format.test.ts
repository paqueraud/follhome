import { describe, expect, it } from 'vitest';
import { date, dateCourte, ecartEnClair, euros, moisAnnee, pourcent } from './format.ts';

const sansEspacesSpeciales = (s: string) => s.replace(/[\u00A0\u202F]/g, ' ');

describe('format', () => {
  it('écrit les dates en jj/mm/aaaa', () => {
    expect(date('2027-03-07')).toBe('07/03/2027');
    expect(date(null)).toBe('—');
    expect(dateCourte('2027-03-07')).toBe('dimanche 07/03');
    expect(moisAnnee('2027-08-01')).toBe('août 2027');
  });

  it('écrit les montants avec une espace des milliers', () => {
    expect(sansEspacesSpeciales(euros(1987.42))).toBe('1 987 €');
    expect(sansEspacesSpeciales(euros(1987.42, true))).toBe('1 987,42 €');
    expect(euros(null)).toBe('—');
  });

  it('écrit les pourcentages', () => {
    expect(sansEspacesSpeciales(pourcent(0.3379))).toBe('33,79 %');
  });

  it('dit les écarts en clair', () => {
    expect(ecartEnClair(0)).toBe('aujourd’hui');
    expect(ecartEnClair(1)).toBe('demain');
    expect(ecartEnClair(5)).toBe('dans 5 jours');
    expect(ecartEnClair(-1)).toBe('hier');
    expect(ecartEnClair(-3)).toBe('en retard de 3 jours');
  });
});
