import { describe, expect, it } from 'vitest';
import { aujourdhuiParis } from './temps.ts';

describe('aujourdhuiParis', () => {
  it('donne la date de Paris même quand il est déjà demain ou encore hier ailleurs', () => {
    // 23 h 30 à Paris (hiver, UTC+1) : 22 h 30 UTC, déjà le lendemain à Tokyo.
    expect(aujourdhuiParis(new Date('2027-01-13T22:30:00Z'))).toBe('2027-01-13');
    // 00 h 30 à Paris : 23 h 30 UTC la veille, encore la veille à New York.
    expect(aujourdhuiParis(new Date('2027-01-13T23:30:00Z'))).toBe('2027-01-14');
  });

  it('suit le changement d’heure', () => {
    // Nuit du passage à l'heure d'été (28/03/2027) : 00 h 30 UTC = 01 h 30 Paris.
    expect(aujourdhuiParis(new Date('2027-03-28T00:30:00Z'))).toBe('2027-03-28');
    // Été (UTC+2) : 22 h 30 UTC = 00 h 30 le lendemain à Paris.
    expect(aujourdhuiParis(new Date('2027-07-01T22:30:00Z'))).toBe('2027-07-02');
  });
});
